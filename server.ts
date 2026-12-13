import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';
import { spawn } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LANGUAGE_NAMES: Record<string, string> = {
  por: 'Portuguese', pt: 'Portuguese', 'pt-br': 'Portuguese (Brazil)', pob: 'Portuguese (Brazil)',
  eng: 'English', en: 'English',
  jpn: 'Japanese', ja: 'Japanese',
  spa: 'Spanish', es: 'Spanish',
  fra: 'French', fre: 'French', fr: 'French',
  deu: 'German', ger: 'German', de: 'German',
  ita: 'Italian', it: 'Italian',
  kor: 'Korean', ko: 'Korean',
  rus: 'Russian', ru: 'Russian',
  zho: 'Chinese', chi: 'Chinese', zh: 'Chinese',
  ara: 'Arabic', ar: 'Arabic',
  hin: 'Hindi', hi: 'Hindi',
  tur: 'Turkish', tr: 'Turkish',
  pol: 'Polish', pl: 'Polish',
  nld: 'Dutch', dut: 'Dutch', nl: 'Dutch',
  swe: 'Swedish', sv: 'Swedish',
  nor: 'Norwegian', no: 'Norwegian',
  fin: 'Finnish', fi: 'Finnish',
  dan: 'Danish', da: 'Danish',
  ces: 'Czech', cze: 'Czech', cs: 'Czech',
  hun: 'Hungarian', hu: 'Hungarian',
  ron: 'Romanian', rum: 'Romanian', ro: 'Romanian',
  ell: 'Greek', gre: 'Greek', el: 'Greek',
  heb: 'Hebrew', he: 'Hebrew',
  tha: 'Thai', th: 'Thai',
  vie: 'Vietnamese', vi: 'Vietnamese',
  ind: 'Indonesian', id: 'Indonesian',
  ukr: 'Ukrainian', uk: 'Ukrainian',
  und: 'Original'
};

function formatLangName(code?: string): string {
  if (!code) return '';
  const clean = code.toLowerCase().replace(/\0+/g, '').trim();
  if (!clean || clean === 'und') return '';
  return LANGUAGE_NAMES[clean] || LANGUAGE_NAMES[clean.split('-')[0]] || clean.toUpperCase();
}

// SSRF Protection: Deny local, private, and cloud metadata addresses
function isPrivateIp(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower.endsWith('.local') || lower.endsWith('.internal')) return true;
  if (lower === '127.0.0.1' || lower === '0.0.0.0' || lower === '::1') return true;
  if (lower === '169.254.169.254') return true;
  const parts = lower.split('.').map(Number);
  if (parts.length === 4 && parts.every(p => !isNaN(p))) {
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
  }
  return false;
}

function validateTargetUrl(rawUrl?: string): URL | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (isPrivateIp(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function fetchUpstreamWithFallback(targetUrl: string, parsedUrl: URL, req: Request): Promise<globalThis.Response> {
  const browserUa = req.headers['user-agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36';
  const baseHeaders: Record<string, string> = {
    'Accept': '*/*',
    'Accept-Language': (req.headers['accept-language'] as string) || 'en-US,en;q=0.9',
    'Accept-Encoding': 'identity'
  };

  if (req.headers.range) {
    baseHeaders['Range'] = req.headers.range as string;
  }

  // Profile 1: No-Referer clean browser request (bypasses strict anti-hotlink CDNs that allow direct browser loads)
  let res = await fetch(targetUrl, {
    headers: { ...baseHeaders, 'User-Agent': browserUa },
    redirect: 'follow'
  });

  // Profile 2: Same-origin Referer + Origin (bypasses CDNs that require their own domain as Referer)
  if (res.status === 403 || res.status === 401 || res.status === 400) {
    res = await fetch(targetUrl, {
      headers: {
        ...baseHeaders,
        'User-Agent': browserUa,
        'Referer': `${parsedUrl.origin}/`,
        'Origin': parsedUrl.origin
      },
      redirect: 'follow'
    });
  }

  // Profile 3: Media Player UA (VLC/Lavf) for raw IPTV / Xtream / media servers
  if (res.status === 403 || res.status === 401 || res.status === 400) {
    res = await fetch(targetUrl, {
      headers: {
        ...baseHeaders,
        'User-Agent': 'VLC/3.0.20 LibVLC/3.0.20'
      },
      redirect: 'follow'
    });
  }

  return res;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use('/api', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Expose-Headers', '*');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // 1. Deep Media Probe Endpoint (ffprobe) - Detects all embedded audio & subtitle tracks in MKV/MP4/WebM/HLS
  app.get('/api/probe', async (req: Request, res: Response) => {
    const parsedUrl = validateTargetUrl(req.query.url as string);
    if (!parsedUrl) {
      return res.status(400).json({ error: 'Invalid URL' });
    }

    const targetUrl = parsedUrl.href;
    const args = [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      '-user_agent', req.headers['user-agent'] || 'Mozilla/5.0',
      '-analyzeduration', '6000000',
      '-probesize', '8000000',
      targetUrl
    ];

    const proc = spawn('ffprobe', args);
    let stdout = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
    }, 9000);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !stdout) {
        return res.status(200).json({ audioTracks: [], subtitleTracks: [], format: 'unknown' });
      }
      try {
        const data = JSON.parse(stdout);
        const streams = Array.isArray(data.streams) ? data.streams : [];
        const formatName = (data.format?.format_name || '').toLowerCase();

        const audioTracks: any[] = [];
        const subtitleTracks: any[] = [];
        let audioOrdinal = 0;
        let subOrdinal = 0;

        for (const s of streams) {
          const tags = s.tags || {};
          const rawLang = tags.language || tags.LANGUAGE || tags.lang || '';
          const rawTitle = (tags.title || tags.TITLE || tags.handler_name || '').replace(/\0+/g, '').trim();
          const friendlyLang = formatLangName(rawLang);
          const codec = (s.codec_name || '').toUpperCase();
          const isDefault = Boolean(s.disposition?.default);
          const isForced = Boolean(s.disposition?.forced);

          const isGenericHandler = /^(soundhandler|videohandler|subtitlehandler|media handler|iso media|gpac|core media)/i.test(rawTitle);
          const cleanTitle = isGenericHandler ? '' : rawTitle;

          if (s.codec_type === 'audio') {
            const channels = Number(s.channels) || 2;
            const chLabel = channels >= 8 ? '7.1' : channels === 6 ? '5.1' : channels === 1 ? 'Mono' : 'Stereo';
            let base = friendlyLang || cleanTitle || `Audio ${audioOrdinal + 1}`;
            if (cleanTitle && friendlyLang && !cleanTitle.toLowerCase().includes(friendlyLang.toLowerCase())) {
              base = `${friendlyLang} (${cleanTitle})`;
            }
            const label = `${base} • ${chLabel}${codec ? ` [${codec}]` : ''}`;
            audioTracks.push({
              id: audioOrdinal,
              streamIndex: s.index,
              label,
              lang: rawLang || 'und',
              codec: s.codec_name || '',
              channels,
              isDefault
            });
            audioOrdinal++;
          } else if (s.codec_type === 'subtitle') {
            const isBitmap = ['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle', 'xsub'].includes((s.codec_name || '').toLowerCase());
            if (isBitmap) continue;

            let base = friendlyLang || cleanTitle || `Subtitle ${subOrdinal + 1}`;
            if (cleanTitle && friendlyLang && !cleanTitle.toLowerCase().includes(friendlyLang.toLowerCase())) {
              base = `${friendlyLang} (${cleanTitle})`;
            }
            if (isForced && !base.toLowerCase().includes('forced')) {
              base += ' (Forced)';
            }
            const codecTag = codec.replace('SUBRIP', 'SRT').replace('MOV_TEXT', 'MP4').replace('ASS', 'ASS/SSA');
            const label = `${base}${codecTag ? ` [${codecTag}]` : ''}`;

            subtitleTracks.push({
              id: subOrdinal,
              streamIndex: s.index,
              label,
              lang: rawLang || 'und',
              codec: s.codec_name || '',
              isDefault,
              isForced
            });
            subOrdinal++;
          }
        }

        return res.json({
          format: formatName,
          duration: Number(data.format?.duration) || 0,
          audioTracks,
          subtitleTracks
        });
      } catch {
        return res.status(200).json({ audioTracks: [], subtitleTracks: [], format: 'unknown' });
      }
    });

    proc.on('error', () => {
      clearTimeout(timer);
      if (!res.headersSent) {
        res.status(200).json({ audioTracks: [], subtitleTracks: [], format: 'unknown' });
      }
    });
  });

  // 2. Embedded Subtitle Extraction Endpoint (ffmpeg -> WebVTT)
  app.get('/api/subtitles', (req: Request, res: Response) => {
    const parsedUrl = validateTargetUrl(req.query.url as string);
    if (!parsedUrl) {
      return res.status(400).send('Invalid URL');
    }

    const trackIdx = Math.max(0, parseInt((req.query.track as string) || '0', 10) || 0);
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    const args = [
      '-v', 'error',
      '-user_agent', req.headers['user-agent'] || 'Mozilla/5.0',
      '-i', parsedUrl.href,
      '-map', `0:s:${trackIdx}`,
      '-f', 'webvtt',
      'pipe:1'
    ];

    const proc = spawn('ffmpeg', args);
    proc.stdout.pipe(res);

    req.on('close', () => {
      proc.kill('SIGKILL');
    });

    proc.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
  });

  // 3. Real-Time Multi-Audio Track Switcher & MKV/Codec Remux Endpoint (ffmpeg -> Fragmented MP4)
  app.get('/api/remux', (req: Request, res: Response) => {
    const parsedUrl = validateTargetUrl(req.query.url as string);
    if (!parsedUrl) {
      return res.status(400).send('Invalid URL');
    }

    const audioIdx = Math.max(0, parseInt((req.query.audio as string) || '0', 10) || 0);
    const startSec = Math.max(0, parseFloat((req.query.start as string) || '0') || 0);

    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Cache-Control', 'no-cache, no-store');

    const args: string[] = ['-v', 'error'];
    if (startSec > 0.5) {
      args.push('-ss', startSec.toFixed(2));
    }
    args.push(
      '-user_agent', req.headers['user-agent'] || 'Mozilla/5.0',
      '-i', parsedUrl.href,
      '-map', '0:v:0',
      '-map', `0:a:${audioIdx}?`,
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-ac', '2',
      '-sn',
      '-f', 'mp4',
      '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
      'pipe:1'
    );

    const proc = spawn('ffmpeg', args);
    proc.stdout.pipe(res);

    req.on('close', () => {
      proc.kill('SIGKILL');
    });

    proc.on('error', () => {
      if (!res.headersSent) res.status(502).end();
    });
  });

  // 4. Multi-Profile Media & HLS Proxy
  const handleProxy = async (req: Request, res: Response) => {
    const parsedUrl = validateTargetUrl(req.query.url as string);
    if (!parsedUrl) {
      return res.status(400).send('Invalid or forbidden URL');
    }
    const targetUrl = parsedUrl.href;

    try {
      const upstreamRes = await fetchUpstreamWithFallback(targetUrl, parsedUrl, req);

      if (!upstreamRes.ok && upstreamRes.status !== 206) {
        return res.status(upstreamRes.status).send(`Upstream error: ${upstreamRes.statusText}`);
      }

      const contentType = upstreamRes.headers.get('content-type') || '';
      const lowerUrl = targetUrl.toLowerCase();
      const isM3u8 =
        lowerUrl.includes('.m3u8') ||
        lowerUrl.includes('.m3u') ||
        contentType.includes('mpegurl') ||
        contentType.includes('application/x-mpegurl');

      if (isM3u8) {
        const text = await upstreamRes.text();
        if (text.includes('#EXTM3U')) {
          const finalBaseUrl = upstreamRes.url || targetUrl;
          const lines = text.split('\n');
          const rewrittenLines = lines.map(line => {
            const trimmed = line.trim();
            if (!trimmed) return line;

            if (trimmed.startsWith('#EXT-X-KEY') || trimmed.startsWith('#EXT-X-MAP') || trimmed.startsWith('#EXT-X-MEDIA')) {
              return trimmed.replace(/URI="([^"]+)"/g, (_match, uri) => {
                try {
                  const absoluteUri = new URL(uri, finalBaseUrl).href;
                  return `URI="/api/hls-proxy?url=${encodeURIComponent(absoluteUri)}"`;
                } catch {
                  return `URI="${uri}"`;
                }
              });
            }

            if (!trimmed.startsWith('#')) {
              try {
                const absoluteSegment = new URL(trimmed, finalBaseUrl).href;
                return `/api/hls-proxy?url=${encodeURIComponent(absoluteSegment)}`;
              } catch {
                return trimmed;
              }
            }

            return line;
          });

          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
          res.setHeader('Cache-Control', 'no-cache, no-store');
          return res.status(200).send(rewrittenLines.join('\n'));
        }
      }

      const defaultMime = lowerUrl.includes('.ts')
        ? 'video/MP2T'
        : lowerUrl.includes('.webm')
        ? 'video/webm'
        : 'video/mp4';

      // Use video/mp4 or video/webm for Matroska so Chrome/Safari native demuxers accept the stream
      const safeContentType =
        contentType.includes('matroska') || contentType.includes('octet-stream') || !contentType
          ? defaultMime
          : contentType;

      res.setHeader('Content-Type', safeContentType);
      res.setHeader('Accept-Ranges', 'bytes');

      const contentLength = upstreamRes.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      const contentRange = upstreamRes.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);

      const etag = upstreamRes.headers.get('etag');
      if (etag) res.setHeader('ETag', etag);

      res.status(upstreamRes.status);

      if (upstreamRes.body) {
        const stream = Readable.fromWeb(upstreamRes.body as any);
        stream.on('error', () => {
          if (!res.writableEnded) res.end();
        });
        res.on('close', () => {
          stream.destroy();
        });
        stream.pipe(res);
      } else {
        res.end();
      }
    } catch (err: any) {
      if (!res.headersSent) {
        res.status(502).send(`Proxy failed: ${err?.message || 'Unknown error'}`);
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  };

  app.get('/api/hls-proxy', handleProxy);
  app.get('/api/proxy', handleProxy);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LytsoPlay server listening on port ${PORT}`);
  });
}

startServer();
