// /src/luong/chuyen.compute.js
// Từ cache Logchuyen → tạo bảng Chuyến (1 dòng / nhân sự),
// MAP Note từ Khách hàng (final_data.json) → rồi tính #1 (Trip/Điểm ghép)
// và cuối cùng gán "Mức lương" vào #2 theo (Chức vụ, #1).
// Action: bus.act('chuyen.compute')

import { computeTripColumn1 } from './trip.counter.js';
import { applyMucluongToChuyen } from './mucluong.mapper.js';

export function registerChuyenCompute({ bus, store, reader, model, renderer, sel, setStatus } = {}) {
  if (!bus || !store || !reader || !model || !renderer || !sel) {
    throw new Error('registerChuyenCompute: thiếu dependency (bus/store/reader/model/renderer/sel)');
  }

  // ========= Utils =========
  const norm = (s) =>
    String(s ?? '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s*\)\s*/g, ')')
      .replace(/\s+/g, ' ')
      .trim();

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const pick  = (row, i) => (i >= 0 ? (row[i] ?? '') : '');

  function parseMonthFromUI() {
    const el = document.getElementById('monthDisplay');
    const s  = (el?.textContent || '').trim();            // "MM/YYYY"
    const m  = s.match(/^(\d{2})\/(\d{4})$/);
    if (!m) throw new Error('Không đọc được tháng (MM/YYYY) từ #monthDisplay.');
    return new Date(Number(m[2]), Number(m[1]) - 1, 1);
  }

  async function waitForLogChuyen(date, timeoutMs = 10000) {
    const ok = (d) => {
      const h = d?.header || d?.headers;
      const r = d?.rows   || d?.data;
      return Array.isArray(h) && h.length > 0 && Array.isArray(r) && r.length > 0;
    };
    const t0 = Date.now();
    let { doc } = await store.getOrFetch(reader, 'logchuyen', date);
    if (ok(doc)) return doc;

    while (Date.now() - t0 < timeoutMs) {
      await sleep(120);
      ({ doc } = await store.getOrFetch(reader, 'logchuyen', date));
      if (ok(doc)) return doc;
    }
    console.warn('[Chuyen.compute] waitForLogChuyen: TIMEOUT');
    return doc;
  }

  async function ensureChuyenKey(date) {
    try {
      const tmp = await store.getOrFetch(reader, 'chuyen', date);
      return tmp.key;
    } catch {
      const mm = String(date.getMonth()+1).padStart(2,'0');
      const yy = date.getFullYear();
      return `chuyen:${mm}-${yy}`;
    }
  }

  // ========= Header index helper =========
  const ALIAS = {
    id:    ['id chuyến','id chuyen','idchuyen','id_chuyen','mã chuyến','ma chuyen','id','trip'],
    ngay:  ['ngày','ngay','date','ngày đi','ngay di'],
    kh:    ['khách hàng','khach hang','khachhang','kh'],
    sl:    ['số lượng','so luong','sl'],
    ca:    ['ca','shift'],
    sharp: ['#','hash','flag'],         // cột "#" sẽ ghi đè "Ca" nếu có
    soxe:  ['số xe','so xe','bs','biển số','bien so'],
    taixe: ['tên tài xế','tai xe','tài xế','ten nhan vien','tên nhân viên','lai xe'],
    phuxe: ['tên phụ xe','phu xe','phụ xe'],
    ma_tx: ['mã nv (tx)','ma nv (tx)','mã tx','ma tx','mã nv','ma nv'],
    ma_px: ['mã nv (px)','ma nv (px)','mã px','ma px'],
    noinhan: ['nơi nhận','noi nhan','noinhan','noi_nhan','noinha','địa chỉ nhận','dia chi nhan','đến','den'],
    noigiao: ['nơi giao','noi giao','noigiao','noi_giao','địa chỉ giao','dia chi giao','giao','từ','tu'],
    dvt: ['đvt','dvt','đơn vị tính','don vi tinh','donvitinh','unit','u','đơn vị','don vi'],
    m1:    ['#1','m1'], m2: ['#2','m2'], m3: ['#3','m3'], m4: ['#4','m4'],
  };

  function buildIndex(headers) {
    const Hn = headers.map(h => norm(h));                // normalized
    const Hr = headers.map(h => String(h ?? '').trim()); // raw
    const map = new Map(Hn.map((h,i)=>[h,i]));
    const idx = {};
    for (const [k, aliases] of Object.entries(ALIAS)) {
      idx[k] = -1;

      // Đặc biệt cho cột "#": ưu tiên khớp RAW chính xác để không dính "#1/#2/…"
      if (k === 'sharp') {
        const j = Hr.findIndex(x => x === '#');
        if (j >= 0) { idx[k] = j; continue; }
      }

      // exact by normalized text
      for (const a of aliases) {
        const key = norm(a);
        if (map.has(key)) { idx[k] = map.get(key); break; }
      }
      if (idx[k] < 0) {
        // contains-fallback (bỏ qua 'sharp' vì dễ match nhầm '#1')
        if (k === 'sharp') continue;
        const toks = aliases[0].split(/\s+/);
        for (let i=0;i<Hn.length;i++){
          const h = Hn[i]; if (toks.every(t=>h.includes(t))) { idx[k]=i; break; }
        }
      }
    }
    return idx;
  }

  // ========= Output header =========
  const CHUYEN_HEADERS = [
    'ID chuyến','Ngày','Khách hàng','Nơi nhận','Nơi giao','ĐVT','Số lượng','Số xe',
    'Tên tài xế','Tên phụ xe','Ca','Mã NV (TX)','Mã NV (PX)','Note'
  ];

  function toChuyenRows(logDoc) {
    const headers = logDoc.header || logDoc.headers || [];
    const rows    = logDoc.rows   || logDoc.data    || [];
    const idx     = buildIndex(headers);

    // DEBUG: In ra headers từ Log gốc và index map
    console.log('[Chuyen.compute] Log chuyến headers:', headers);
    console.log('[Chuyen.compute] Index map:', idx);

    const out = [];
    for (const r of rows) {
      const idVal   = pick(r, idx.id);
      const ngayVal = pick(r, idx.ngay);
      const khVal   = pick(r, idx.kh);
      const noinhan = pick(r, idx.noinhan);
      const noigiao = pick(r, idx.noigiao);
      const dvtVal  = pick(r, idx.dvt);
      const slVal   = pick(r, idx.sl);
      const soxeVal = pick(r, idx.soxe);
      const tx      = idx.taixe >= 0 ? String(r[idx.taixe] ?? '').trim() : '';
      const px      = idx.phuxe >= 0 ? String(r[idx.phuxe] ?? '').trim() : '';
      const maTX    = idx.ma_tx >= 0 ? String(r[idx.ma_tx] ?? '').trim() : '';
      const maPX    = idx.ma_px >= 0 ? String(r[idx.ma_px] ?? '').trim() : '';

      // Ưu tiên lấy "Ca" từ cột "#", nếu trống thì dùng cột "Ca" như cũ
      const caFromSharp = idx.sharp >= 0 ? String(r[idx.sharp] ?? '').trim() : '';
      const caValue     = caFromSharp || (idx.ca >= 0 ? String(r[idx.ca] ?? '').trim() : '');

      // Nếu dòng không có thông tin quan trọng thì bỏ qua
      if (!idVal && !ngayVal && !khVal && !tx && !px && !soxeVal) continue;

      // Tạo một dòng duy nhất chứa cả tài xế và phụ xe (tên + mã)
      out.push([
        idVal, ngayVal, khVal, noinhan, noigiao, dvtVal, slVal, soxeVal,
        tx, px, caValue, maTX, maPX, /* Note */ ''
      ]);
    }
    
    // DEBUG: In ra output với headers
    console.log('[Chuyen.compute] Output headers:', CHUYEN_HEADERS);
    console.log('[Chuyen.compute] Output rows (first 3):', out.slice(0, 3));
    console.log('[Chuyen.compute] Total rows generated:', out.length);
    
    return out;
  }

  // ====== NOTE MAPPING ======
  async function getKhachHangNoteMap() {
    let ref = null;
    try {
      ref = (store.getReference && store.getReference()) ||
            store.refSheets || store.reference || store.refs || null;
    } catch(_) {}
    const sheets = ref?.sheets || ref || null;
    let khSheet = sheets?.khachhang || null;

    if (!khSheet) {
      try {
        const { sheets: s2 } = await reader.loadFinal();
        khSheet = s2?.khachhang || null;
      } catch(err) {
        console.warn('[Chuyen.compute] Không lấy được final_data:', err);
      }
    }
    if (!khSheet) return new Map();

    const headers = khSheet.headers || khSheet.header || [];
    const rows    = khSheet.data    || khSheet.rows   || [];

    let khIdx = -1, noteIdx = -1;
    headers.forEach((h,i)=>{
      const n = norm(h);
      if (khIdx   < 0 && (n.includes('khach') && n.includes('hang'))) khIdx = i;
      if (noteIdx < 0 && (n === 'note' || (n.includes('ghi') && n.includes('chu')))) noteIdx = i;
    });
    if (khIdx < 0 || noteIdx < 0) return new Map();

    const map = new Map();
    for (const r of rows) {
      const kh = norm(r[khIdx]);
      const nt = String(r[noteIdx] ?? '').trim();
      if (!kh || !nt) continue;
      if (!map.has(kh)) map.set(kh, nt); // giữ ghi chú đầu tiên
    }
    return map;
  }

  function ensureCol(header, rows, name) {
    let i = header.findIndex(h => norm(h) === norm(name));
    if (i >= 0) return i;
    header.push(name);
    i = header.length - 1;
    for (const r of rows) r[i] = r[i] ?? '';
    return i;
  }

  // ========= Core flow =========
  let running = false;

  async function computeAndShow() {
    if (running) { console.warn('[Chuyen.compute] đang chạy, bỏ qua lần gọi thêm'); return; }
    running = true;
    try {
      const date = parseMonthFromUI();
      const thang = date.getMonth() + 1;
      const nam = date.getFullYear();
      
      setStatus && setStatus('Đang tính chuyến từ server...');
      console.log('[Chuyen.compute] Gọi API /api/chuyen/compute cho:', `${thang}/${nam}`);

      // Gọi API server để tính chuyến (code ẩn, không expose client-side)
      const base = window.API_BASE_URL || window.location.origin || '';
      const response = await fetch(`${base}/api/chuyen/compute`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thang, nam }),
        credentials: 'same-origin'
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || `HTTP ${response.status}`);
      }

      const result = await response.json();
      console.log('[Chuyen.compute] API Response:', result);
      
      if (!result.success) {
        throw new Error(result.error || 'API failed');
      }

      const payload = { headers: result.headers, data: result.data };

      // Đẩy vào grid & render
      const key = await ensureChuyenKey(date);
      store.docs.set(key, { header: payload.headers, rows: payload.data, fmt: {}, dirty: false, version: 0 });
      store.toModel(key, model, renderer);
      renderer.render();

      setStatus && setStatus(`Chuyến: ${result.count} dòng (từ server)`);
      console.log('[Chuyen.compute] Render complete - 14 cột, ' + result.count + ' dòng');
    } catch (e) {
      console.error('[Chuyen.compute] Lỗi:', e);
      setStatus && setStatus('Lỗi tính chuyến – ' + e.message);
    } finally {
      running = false;
    }
  }

  // ===== Action & Console API =====
  bus.registerAction?.('chuyen.compute', () => computeAndShow());
  window.LuongCalc = Object.assign(window.LuongCalc || {}, {
    chuyenCompute: () => computeAndShow()
  });
}
