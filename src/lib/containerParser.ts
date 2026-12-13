import { resolveMediaBlob } from './mediaRegistry';

export interface ExtractedTrack {
  id: number;
  trackNumber: number;
  type: 'audio' | 'subtitle' | 'video';
  name?: string;
  language?: string;
  codec?: string;
  channels?: number;
  sampleRate?: number;
  label: string;
  isDefault?: boolean;
  isForced?: boolean;
}

export interface SubtitleCue {
  start: number; // in seconds
  end: number;   // in seconds
  text: string;
  trackNumber: number;
}

export interface ParsedContainerResult {
  container: 'mkv' | 'webm' | 'mp4' | 'hls' | 'ogg' | 'unknown';
  audioTracks: ExtractedTrack[];
  subtitleTracks: ExtractedTrack[];
  embeddedCues: SubtitleCue[];
}

const LANGUAGE_MAP: Record<string, string> = {
  por: 'Portuguese', pt: 'Portuguese', 'pt-br': 'Portuguese (Brazil)', 'pt-pt': 'Portuguese (Portugal)', pob: 'Portuguese (Brazil)',
  eng: 'English', en: 'English', 'en-us': 'English (US)', 'en-gb': 'English (UK)',
  jpn: 'Japanese', ja: 'Japanese',
  spa: 'Spanish', es: 'Spanish', 'es-419': 'Spanish (Latin America)', 'es-es': 'Spanish (Spain)',
  fra: 'French', fre: 'French', fr: 'French',
  deu: 'German', ger: 'German', de: 'German',
  ita: 'Italian', it: 'Italian',
  kor: 'Korean', ko: 'Korean',
  rus: 'Russian', ru: 'Russian',
  zho: 'Chinese', chi: 'Chinese', zh: 'Chinese', 'zh-cn': 'Chinese (Simplified)', 'zh-tw': 'Chinese (Traditional)',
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
  und: 'Original', mul: 'Multiple Languages', zxx: 'No Linguistic Content'
};

export function getFriendlyLanguage(code?: string): string {
  if (!code) return '';
  const clean = code.toLowerCase().replace(/\0+/g, '').trim();
  if (!clean || clean === 'und') return '';
  return LANGUAGE_MAP[clean] || LANGUAGE_MAP[clean.split('-')[0]] || clean.toUpperCase();
}

export function detectMagicBytes(bytes: Uint8Array): 'mkv' | 'webm' | 'mp4' | 'hls' | 'ogg' | 'unknown' {
  if (bytes.length < 4) return 'unknown';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'mkv';
  if (bytes.length >= 8) {
    const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (ftyp === 'ftyp' || ftyp === 'moov' || ftyp === 'styp' || ftyp === 'mdat' || ftyp === 'free') return 'mp4';
  }
  if (bytes.length >= 7 && String.fromCharCode(...bytes.slice(0, 7)) === '#EXTM3U') return 'hls';
  if (bytes.length >= 4 && String.fromCharCode(...bytes.slice(0, 4)) === 'OggS') return 'ogg';
  return 'unknown';
}

function readEbmlId(view: DataView, offset: number, maxOffset: number): { id: number; length: number } | null {
  if (offset >= maxOffset) return null;
  const firstByte = view.getUint8(offset);
  if (firstByte === 0) return null;
  let length = 1;
  let mask = 0x80;
  while ((firstByte & mask) === 0 && length <= 4) {
    mask >>= 1;
    length++;
  }
  if (length > 4 || offset + length > maxOffset) return null;
  let id = 0;
  for (let i = 0; i < length; i++) {
    id = (id * 256) + view.getUint8(offset + i);
  }
  return { id: id >>> 0, length };
}

function readEbmlDataSize(view: DataView, offset: number, maxOffset: number): { size: number; length: number; isUnknown: boolean } | null {
  if (offset >= maxOffset) return null;
  const firstByte = view.getUint8(offset);
  if (firstByte === 0) return null;
  let length = 1;
  let mask = 0x80;
  while ((firstByte & mask) === 0 && length <= 8) {
    mask >>= 1;
    length++;
  }
  if (length > 8 || offset + length > maxOffset) return null;
  let value = firstByte & (mask - 1);
  let allOnes = value === (mask - 1);
  for (let i = 1; i < length; i++) {
    const b = view.getUint8(offset + i);
    if (b !== 0xff) allOnes = false;
    value = (value * 256) + b;
  }
  return { size: allOnes ? (maxOffset - offset - length) : value, length, isUnknown: allOnes };
}

function readUint(view: DataView, offset: number, length: number): number {
  let val = 0;
  const maxLen = Math.min(length, view.byteLength - offset);
  for (let i = 0; i < maxLen; i++) {
    val = (val * 256) + view.getUint8(offset + i);
  }
  return val;
}

function decodeCleanString(decoder: TextDecoder, buffer: ArrayBuffer, offset: number, length: number): string {
  if (length <= 0 || offset + length > buffer.byteLength) return '';
  return decoder.decode(new Uint8Array(buffer, offset, length)).replace(/\0+/g, '').trim();
}

export function cleanSubText(rawText: string): string {
  if (!rawText) return '';
  let text = rawText.replace(/\0+/g, '').trim();
  if (!text) return '';

  // 1. Handle standalone .ASS Dialogue format: Dialogue: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text
  if (text.startsWith('Dialogue:')) {
    const parts = text.split(',');
    if (parts.length >= 10) {
      text = parts.slice(9).join(',');
    }
  } else {
    // 2. Handle Matroska embedded S_TEXT/ASS & S_TEXT/SSA Block format:
    // ReadOrder,Layer,Style,Name,MarginL,MarginR,MarginV,Effect,Text (8 commas before Text!)
    const assBlockMatch = /^\d+,\d+,[^,]*,[^,]*,\d+,\d+,\d+,[^,]*,([\s\S]*)$/.exec(text);
    if (assBlockMatch) {
      text = assBlockMatch[1];
    }
  }

  // 3. Ignore ASS vector drawing lines ({\p1}...{\p0} or {\p1}...)
  if (/\{\\[^}]*\\p[1-9][^}]*\}/.test(text)) {
    text = text.replace(/\{\\[^}]*\\p[1-9][^}]*\}[\s\S]*?(\{\\[^}]*\\p0[^}]*\}|$)/g, '');
  }

  // 4. Strip ASS override tags {...}, HTML tags, and convert \N / \n / \h
  return text
    .replace(/\{[^}]*\}/g, '')
    .replace(/\\N/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\\h/g, ' ')
    .replace(/<\/?[a-zA-Z][^>]*>/g, '')
    .trim();
}

export function parseMatroskaBuffer(buffer: ArrayBuffer): ParsedContainerResult {
  const result: ParsedContainerResult = { container: 'mkv', audioTracks: [], subtitleTracks: [], embeddedCues: [] };
  const view = new DataView(buffer);
  const totalBytes = buffer.byteLength;
  const textDecoder = new TextDecoder('utf-8');

  // Parse TimecodeScale (0x2AD7B1) if present in SegmentInfo (default 1,000,000 ns = 1ms)
  let timecodeScaleNs = 1000000;
  for (let i = 0; i < Math.min(totalBytes - 8, 65536); i++) {
    if (view.getUint8(i) === 0x2a && view.getUint8(i + 1) === 0xd7 && view.getUint8(i + 2) === 0xb1) {
      const sz = readEbmlDataSize(view, i + 3, totalBytes);
      if (sz && sz.size >= 1 && sz.size <= 8 && i + 3 + sz.length + sz.size <= totalBytes) {
        const val = readUint(view, i + 3 + sz.length, sz.size);
        if (val > 0 && val <= 1000000000) {
          timecodeScaleNs = val;
          break;
        }
      }
    }
  }

  // Locate Tracks element (0x1654AE6B)
  let tracksOffset = -1;
  for (let i = 0; i < Math.min(totalBytes - 4, 16 * 1024 * 1024); i++) {
    if (
      view.getUint8(i) === 0x16 &&
      view.getUint8(i + 1) === 0x54 &&
      view.getUint8(i + 2) === 0xae &&
      view.getUint8(i + 3) === 0x6b
    ) {
      tracksOffset = i;
      break;
    }
  }

  const subTrackNums = new Set<number>();
  if (tracksOffset !== -1) {
    const tracksSize = readEbmlDataSize(view, tracksOffset + 4, totalBytes);
    if (tracksSize) {
      let cur = tracksOffset + 4 + tracksSize.length;
      const tracksEnd = Math.min(totalBytes, cur + tracksSize.size);

      while (cur < tracksEnd - 2) {
        const entryIdInfo = readEbmlId(view, cur, tracksEnd);
        if (!entryIdInfo) { cur++; continue; }
        const entrySizeInfo = readEbmlDataSize(view, cur + entryIdInfo.length, tracksEnd);
        if (!entrySizeInfo) { cur++; continue; }

        const entryContentStart = cur + entryIdInfo.length + entrySizeInfo.length;
        const entryContentEnd = Math.min(tracksEnd, entryContentStart + entrySizeInfo.size);
        cur = entryContentEnd;

        if (entryIdInfo.id !== 0xae) continue; // TrackEntry (0xAE)

        let trackNum = 0;
        let trackType = 0;
        let trackName = '';
        let langIso = '';
        let langBcp47 = '';
        let trackCodec = '';
        let channels = 2;
        let sampleRate = 48000;
        let isDefault = true;
        let isForced = false;

        let subCur = entryContentStart;
        while (subCur < entryContentEnd - 1) {
          const idInfo = readEbmlId(view, subCur, entryContentEnd);
          if (!idInfo) break;
          const sizeInfo = readEbmlDataSize(view, subCur + idInfo.length, entryContentEnd);
          if (!sizeInfo) break;

          const dataOffset = subCur + idInfo.length + sizeInfo.length;
          const dataLen = sizeInfo.size;
          subCur = dataOffset + dataLen;
          if (dataOffset + dataLen > entryContentEnd) break;

          const id = idInfo.id;
          if (id === 0xd7) trackNum = readUint(view, dataOffset, dataLen);
          else if (id === 0x83) trackType = view.getUint8(dataOffset);
          else if (id === 0x88) isDefault = view.getUint8(dataOffset) !== 0;
          else if (id === 0x55aa) isForced = view.getUint8(dataOffset) !== 0;
          else if (id === 0x536e) trackName = decodeCleanString(textDecoder, buffer, dataOffset, dataLen);
          else if (id === 0x22b59c) langIso = decodeCleanString(textDecoder, buffer, dataOffset, dataLen);
          else if (id === 0x22b59d || id === 0x22b59e) langBcp47 = decodeCleanString(textDecoder, buffer, dataOffset, dataLen);
          else if (id === 0x86) trackCodec = decodeCleanString(textDecoder, buffer, dataOffset, dataLen);
          else if (id === 0xe1) {
            let aCur = dataOffset;
            const aEnd = dataOffset + dataLen;
            while (aCur < aEnd - 1) {
              const aId = readEbmlId(view, aCur, aEnd);
              if (!aId) break;
              const aSize = readEbmlDataSize(view, aCur + aId.length, aEnd);
              if (!aSize) break;
              const aData = aCur + aId.length + aSize.length;
              aCur = aData + aSize.size;
              if (aData + aSize.size > aEnd) break;
              if (aId.id === 0x9f) channels = readUint(view, aData, aSize.size);
              else if (aId.id === 0xb5) {
                if (aSize.size === 4) sampleRate = Math.round(view.getFloat32(aData));
                else if (aSize.size === 8) sampleRate = Math.round(view.getFloat64(aData));
              }
            }
          }
        }

        if (trackNum > 0) {
          const effectiveLang = (langBcp47 && langBcp47.toLowerCase() !== 'und') ? langBcp47 : (langIso || 'und');
          const friendlyLang = getFriendlyLanguage(effectiveLang);
          const codecClean = trackCodec
            .replace(/^A_/, '')
            .replace(/^S_TEXT\//, '')
            .replace(/^S_/, '')
            .replace('UTF8', 'SRT');

          let baseLabel = friendlyLang || trackName || (trackType === 2 ? `Audio ${result.audioTracks.length + 1}` : `Subtitle ${result.subtitleTracks.length + 1}`);
          if (trackName && friendlyLang && !trackName.toLowerCase().includes(friendlyLang.toLowerCase())) {
            baseLabel = `${friendlyLang} (${trackName})`;
          }
          if (isForced && !baseLabel.toLowerCase().includes('forced')) {
            baseLabel += ' (Forced)';
          }

          if (trackType === 2) {
            const chDesc = channels >= 8 ? '7.1' : channels === 6 ? '5.1' : channels === 1 ? 'Mono' : 'Stereo';
            const fullLabel = `${baseLabel} • ${chDesc}${codecClean ? ` [${codecClean}]` : ''}`;
            result.audioTracks.push({
              id: result.audioTracks.length,
              trackNumber: trackNum,
              type: 'audio',
              name: trackName,
              language: effectiveLang,
              codec: trackCodec,
              channels,
              sampleRate,
              label: fullLabel,
              isDefault,
              isForced
            });
          } else if (trackType === 17) {
            // Skip bitmap PGS/VobSub tracks that cannot be decoded as text
            if (trackCodec.includes('PGS') || trackCodec.includes('VOBSUB') || trackCodec.includes('DVBSUB')) {
              continue;
            }
            subTrackNums.add(trackNum);
            const fullLabel = `${baseLabel}${codecClean ? ` [${codecClean}]` : ''}`;
            result.subtitleTracks.push({
              id: result.subtitleTracks.length,
              trackNumber: trackNum,
              type: 'subtitle',
              name: trackName,
              language: effectiveLang,
              codec: trackCodec,
              label: fullLabel,
              isDefault,
              isForced
            });
          }
        }
      }
    }
  }

  if (subTrackNums.size > 0) {
    scanMatroskaClustersForCues(view, buffer, subTrackNums, timecodeScaleNs, result.embeddedCues);
  }
  return result;
}

/**
 * Structured EBML Cluster walker:
 * Locates Cluster (0x1F43B675) elements and traverses their direct child elements:
 * - Timestamp (0xE7) [supports 1..8 byte unsigned integer!]
 * - SimpleBlock (0xA3)
 * - BlockGroup (0xA0) -> Block (0xA1) + BlockDuration (0x9B)
 */
export function scanMatroskaClustersForCues(
  view: DataView,
  buffer: ArrayBuffer,
  subTrackNums: Set<number>,
  timecodeScaleNs: number,
  outCues: SubtitleCue[]
) {
  const total = view.byteLength;
  const textDecoder = new TextDecoder('utf-8');
  const scaleToSec = timecodeScaleNs / 1e9; // default 1,000,000 / 1e9 = 0.001 (ms -> sec)

  let i = 0;
  while (i < total - 8) {
    // Look for Cluster ID: 0x1F 0x43 0xB6 0x75
    if (
      view.getUint8(i) === 0x1f &&
      view.getUint8(i + 1) === 0x43 &&
      view.getUint8(i + 2) === 0xb6 &&
      view.getUint8(i + 3) === 0x75
    ) {
      const clusterSizeInfo = readEbmlDataSize(view, i + 4, total);
      if (!clusterSizeInfo) {
        i++;
        continue;
      }

      let cPos = i + 4 + clusterSizeInfo.length;
      const cEnd = clusterSizeInfo.isUnknown
        ? total
        : Math.min(total, cPos + clusterSizeInfo.size);

      let clusterTimestampTicks = 0;

      while (cPos < cEnd - 2) {
        // If unknown-sized cluster hits next Cluster ID, break to outer loop
        if (
          cPos + 4 <= total &&
          view.getUint8(cPos) === 0x1f &&
          view.getUint8(cPos + 1) === 0x43 &&
          view.getUint8(cPos + 2) === 0xb6 &&
          view.getUint8(cPos + 3) === 0x75
        ) {
          break;
        }

        const elId = readEbmlId(view, cPos, cEnd);
        if (!elId) {
          cPos++;
          continue;
        }
        const elSize = readEbmlDataSize(view, cPos + elId.length, cEnd);
        if (!elSize) {
          cPos++;
          continue;
        }

        const elDataStart = cPos + elId.length + elSize.length;
        const elDataEnd = Math.min(cEnd, elDataStart + elSize.size);

        if (elId.id === 0xe7) {
          // Cluster Timestamp (supports 1, 2, 3, 4, 8 byte uints!)
          clusterTimestampTicks = readUint(view, elDataStart, elSize.size);
        } else if (elId.id === 0xa3) {
          // SimpleBlock (0xA3)
          parseSubtitleBlockPayload(view, buffer, textDecoder, elDataStart, elDataEnd, clusterTimestampTicks, undefined, scaleToSec, subTrackNums, outCues);
        } else if (elId.id === 0xa0) {
          // BlockGroup (0xA0) -> contains Block (0xA1) and optional BlockDuration (0x9B)
          let bgPos = elDataStart;
          let blockStart = -1;
          let blockEnd = -1;
          let blockDurationTicks: number | undefined = undefined;

          while (bgPos < elDataEnd - 2) {
            const bgId = readEbmlId(view, bgPos, elDataEnd);
            if (!bgId) break;
            const bgSize = readEbmlDataSize(view, bgPos + bgId.length, elDataEnd);
            if (!bgSize) break;
            const bgDataStart = bgPos + bgId.length + bgSize.length;
            const bgDataEnd = Math.min(elDataEnd, bgDataStart + bgSize.size);
            if (bgId.id === 0xa1) {
              blockStart = bgDataStart;
              blockEnd = bgDataEnd;
            } else if (bgId.id === 0x9b) {
              blockDurationTicks = readUint(view, bgDataStart, bgSize.size);
            }
            bgPos = bgDataEnd;
          }

          if (blockStart !== -1 && blockEnd > blockStart) {
            parseSubtitleBlockPayload(view, buffer, textDecoder, blockStart, blockEnd, clusterTimestampTicks, blockDurationTicks, scaleToSec, subTrackNums, outCues);
          }
        }

        cPos = elDataEnd;
      }

      i = Math.max(i + 4, cPos);
    } else {
      i++;
    }
  }
}

function parseSubtitleBlockPayload(
  view: DataView,
  buffer: ArrayBuffer,
  textDecoder: TextDecoder,
  dataStart: number,
  dataEnd: number,
  clusterTimestampTicks: number,
  blockDurationTicks: number | undefined,
  scaleToSec: number,
  subTrackNums: Set<number>,
  outCues: SubtitleCue[]
) {
  const trackVint = readEbmlDataSize(view, dataStart, dataEnd);
  if (!trackVint) return;
  const trackNum = trackVint.size;
  if (!subTrackNums.has(trackNum)) return;

  const headerEnd = dataStart + trackVint.length + 3; // 2-byte int16 relative timecode + 1-byte flags
  if (headerEnd >= dataEnd) return;

  const relTimeTicks = view.getInt16(dataStart + trackVint.length);
  const textLen = dataEnd - headerEnd;
  if (textLen <= 0 || textLen > 16384) return;

  const raw = textDecoder.decode(new Uint8Array(buffer, headerEnd, textLen));
  const clean = cleanSubText(raw);
  if (!clean) return;

  const startSec = Math.max(0, (clusterTimestampTicks + relTimeTicks) * scaleToSec);
  const durationSec =
    blockDurationTicks !== undefined && blockDurationTicks > 0
      ? Math.max(0.4, Math.min(15, blockDurationTicks * scaleToSec))
      : Math.max(2.0, Math.min(6.5, clean.length * 0.075));

  outCues.push({
    start: startSec,
    end: startSec + durationSec,
    text: clean,
    trackNumber: trackNum
  });
}

export function parseMp4Buffer(buffer: ArrayBuffer): ParsedContainerResult {
  const result: ParsedContainerResult = { container: 'mp4', audioTracks: [], subtitleTracks: [], embeddedCues: [] };
  const view = new DataView(buffer);
  const total = buffer.byteLength;
  const textDecoder = new TextDecoder('utf-8');
  let cur = 0;

  while (cur < total - 8) {
    let boxLen = view.getUint32(cur);
    const boxType = String.fromCharCode(view.getUint8(cur + 4), view.getUint8(cur + 5), view.getUint8(cur + 6), view.getUint8(cur + 7));
    if (boxLen === 0) boxLen = total - cur;
    else if (boxLen === 1 && cur + 16 <= total) {
      boxLen = Number(view.getBigUint64(cur + 8));
    }
    if (boxLen < 8 || cur + boxLen > total) break;

    if (boxType === 'moov') {
      let trakCur = cur + 8;
      const moovEnd = Math.min(total, cur + boxLen);
      let tIdx = 1;
      while (trakCur < moovEnd - 8) {
        const subLen = view.getUint32(trakCur);
        if (subLen < 8 || trakCur + subLen > moovEnd) break;
        const subType = String.fromCharCode(view.getUint8(trakCur + 4), view.getUint8(trakCur + 5), view.getUint8(trakCur + 6), view.getUint8(trakCur + 7));
        if (subType === 'trak') {
          let p = trakCur + 8;
          const trakEnd = trakCur + subLen;
          let hdlr = '';
          let lang = '';
          let trackTitle = '';

          while (p < trakEnd - 8) {
            const inLen = view.getUint32(p);
            if (inLen < 8 || p + inLen > trakEnd) break;
            const inType = String.fromCharCode(view.getUint8(p + 4), view.getUint8(p + 5), view.getUint8(p + 6), view.getUint8(p + 7));
            if (inType === 'mdia') {
              let m = p + 8;
              const mdiaEnd = p + inLen;
              while (m < mdiaEnd - 8) {
                const aLen = view.getUint32(m);
                if (aLen < 8 || m + aLen > mdiaEnd) break;
                const aType = String.fromCharCode(view.getUint8(m + 4), view.getUint8(m + 5), view.getUint8(m + 6), view.getUint8(m + 7));
                if (aType === 'hdlr' && m + 20 <= mdiaEnd) {
                  hdlr = String.fromCharCode(view.getUint8(m + 16), view.getUint8(m + 17), view.getUint8(m + 18), view.getUint8(m + 19));
                  if (m + 24 < m + aLen) {
                    const nameBytes = new Uint8Array(buffer, m + 24, (m + aLen) - (m + 24));
                    const rawHandlerName = textDecoder.decode(nameBytes).replace(/^[\0\x01-\x1f]+|[\0]+$/g, '').trim();
                    if (rawHandlerName && !/^(soundhandler|videohandler|subtitlehandler|media handler|iso media|gpac|core media)/i.test(rawHandlerName)) {
                      trackTitle = rawHandlerName;
                    }
                  }
                } else if (aType === 'mdhd' && m + 24 <= mdiaEnd) {
                  const ver = view.getUint8(m + 8);
                  const off = ver === 1 ? m + 32 : m + 20;
                  if (off + 2 <= mdiaEnd) {
                    const r = view.getUint16(off);
                    lang = `${String.fromCharCode(((r >> 10) & 0x1f) + 0x60)}${String.fromCharCode(((r >> 5) & 0x1f) + 0x60)}${String.fromCharCode((r & 0x1f) + 0x60)}`;
                  }
                }
                m += aLen;
              }
            }
            p += inLen;
          }

          const fLang = getFriendlyLanguage(lang);
          let baseLabel = fLang || trackTitle;
          if (trackTitle && fLang && !trackTitle.toLowerCase().includes(fLang.toLowerCase())) {
            baseLabel = `${fLang} (${trackTitle})`;
          }

          if (hdlr === 'soun') {
            result.audioTracks.push({
              id: result.audioTracks.length,
              trackNumber: tIdx,
              type: 'audio',
              language: lang,
              name: trackTitle,
              label: baseLabel ? `${baseLabel} • Stereo [MP4]` : `Audio ${result.audioTracks.length + 1} [MP4]`
            });
          } else if (['sbtl', 'subt', 'text', 'clcp'].includes(hdlr)) {
            result.subtitleTracks.push({
              id: result.subtitleTracks.length,
              trackNumber: tIdx,
              type: 'subtitle',
              language: lang,
              name: trackTitle,
              label: baseLabel ? `${baseLabel} [MP4]` : `Subtitle ${result.subtitleTracks.length + 1} [MP4]`
            });
          }
          tIdx++;
        }
        trakCur += subLen;
      }
      break;
    }
    cur += boxLen;
  }
  return result;
}

export async function inspectMediaSource(source: string | File): Promise<ParsedContainerResult> {
  if (typeof source === 'string' && (source.includes('.m3u8') || source.includes('.m3u') || source.includes('/api/hls-proxy'))) {
    return { container: 'hls', audioTracks: [], subtitleTracks: [], embeddedCues: [] };
  }

  // 1. Local File or Blob URL
  const blob = await resolveMediaBlob(source);
  if (blob) {
    const slice = blob.slice(0, Math.min(blob.size, 16 * 1024 * 1024));
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const container = detectMagicBytes(bytes);

    if (container === 'mkv' || container === 'webm') {
      return parseMatroskaBuffer(buffer);
    } else if (container === 'mp4') {
      return parseMp4Buffer(buffer);
    }
    return { container, audioTracks: [], subtitleTracks: [], embeddedCues: [] };
  }

  // 2. Remote HTTP/HTTPS URL: lightweight 512KB Range header probe if needed
  if (typeof source === 'string' && (source.startsWith('http://') || source.startsWith('https://'))) {
    try {
      const res = await fetch(source, {
        headers: { Range: 'bytes=0-524287' },
        referrerPolicy: 'no-referrer'
      });
      if (res.ok || res.status === 206) {
        const buffer = await res.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const container = detectMagicBytes(bytes);
        if (container === 'mkv' || container === 'webm') {
          return parseMatroskaBuffer(buffer);
        } else if (container === 'mp4') {
          return parseMp4Buffer(buffer);
        }
      }
    } catch {
      // Handled by server /api/probe
    }
  }

  return { container: 'unknown', audioTracks: [], subtitleTracks: [], embeddedCues: [] };
}

/**
 * Background progressive scanner to extract all subtitle cues from local MKV/WebM files
 */
export async function extractAllSubtitleCues(
  source: string | File,
  subtitleTrackNums: Set<number>,
  onCuesBatch: (cues: SubtitleCue[]) => void
): Promise<void> {
  const blob = await resolveMediaBlob(source);
  if (!blob || subtitleTrackNums.size === 0) return;

  // Read TimecodeScale from first 64KB
  let timecodeScaleNs = 1000000;
  try {
    const headBuf = await blob.slice(0, Math.min(blob.size, 65536)).arrayBuffer();
    const headView = new DataView(headBuf);
    for (let i = 0; i < headBuf.byteLength - 8; i++) {
      if (headView.getUint8(i) === 0x2a && headView.getUint8(i + 1) === 0xd7 && headView.getUint8(i + 2) === 0xb1) {
        const sz = readEbmlDataSize(headView, i + 3, headBuf.byteLength);
        if (sz && sz.size >= 1 && sz.size <= 8) {
          const val = readUint(headView, i + 3 + sz.length, sz.size);
          if (val > 0 && val <= 1000000000) timecodeScaleNs = val;
          break;
        }
      }
    }
  } catch {}

  const chunkSize = 12 * 1024 * 1024; // 12MB slices
  let offset = 0;
  const total = blob.size;

  while (offset < total) {
    const end = Math.min(total, offset + chunkSize);
    const slice = blob.slice(offset, end);
    const buf = await slice.arrayBuffer();
    const view = new DataView(buf);
    const batch: SubtitleCue[] = [];

    scanMatroskaClustersForCues(view, buf, subtitleTrackNums, timecodeScaleNs, batch);
    if (batch.length > 0) {
      onCuesBatch(batch);
    }

    offset = end - 128 * 1024; // Overlap 128KB for boundary clusters
    if (offset >= total - 128 * 1024) break;

    await new Promise(r => setTimeout(r, 16));
  }
}
