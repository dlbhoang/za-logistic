/**
 * data.js - Chấm công module
 * 
 * Quản lý dữ liệu check-in/check-out với nguồn SSOT: final_data.json
 * - Gợi ý từ final_data.json qua API_URLS.finalData() + API_HEADERS()
 * - HTML: index2.html với <input id="maNV" list="dsMaNV"> & <input id="soXe" list="dsSoXe">
 * - Khởi tạo: initChamCong() sau DOM ready; Submit: submitAttendance('checkin'|'checkout')
 */

(function () {
  'use strict';

  // ==================== UTILITIES ====================

  /** DOM query helper */
  const $ = (id) => document.getElementById(id);

  /** Zero-pad number to 2 digits */
  const pad = (num) => String(num).padStart(2, '0');

  /** Normalize string: trim, remove Vietnamese diacritics, lowercase */
  const norm = (str) => String(str || '')
    .trim()
    .normalize('NFD')
    .replace(/\p{Diacritic}+/gu, '')
    .toLowerCase();

  // read logged-in user info from storage
  function getLoggedUser() {
    try {
      return JSON.parse(localStorage.getItem('user_info') || 'null');
    } catch (error) {
      return null;
    }
  }

  /** Display status message with optional level styling */
  function showStatus(message, level = 'info') {
    const statusEl = $('loadStatus');
    if (!statusEl) return;

    statusEl.textContent = message;
    statusEl.classList.remove('ok', 'warn');

    if (level === 'success') statusEl.classList.add('ok');
    else if (level === 'error') statusEl.classList.add('warn');
  }

  /** Get current timestamp in ISO format (local time, no timezone offset) */
  function nowLocalISO() {
    const now = new Date();
    const utcTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return utcTime.toISOString().slice(0, 19); // YYYY-MM-DDTHH:mm:ss
  }

  /** Convert date/time string to YYYY-MM-DD format */
  function toYMD(value) {
    const str = String(value || '').trim();

    // Try ISO format: YYYY-MM-DD...
    let match = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return match[0];

    // Try DD/MM/YYYY format
    match = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (match) return `${match[3]}-${pad(match[2])}-${pad(match[1])}`;

    return str.slice(0, 10);
  }

  // ==================== COLUMN MAPPING ====================

  const STD_HEADERS = [
    'Ngày', 'Mã NV', 'Tên nhân viên', 'Ca', 'Số xe', 'Chức vụ',
    'Giờ vào', 'Giờ ra', 'Ghi chú', 'Vị trí', '#'
  ];

  /**
   * Map column header text to standard key
   * Handles various naming conventions (Vietnamese, English, variations)
   */
  function keyOf(headerLabel) {
    const normalized = norm(headerLabel);

    if (normalized.includes('ngay')) return 'ngay';

    if (normalized === 'ma nv' || 
        (normalized.includes('ma') && 
         (normalized.includes('nv') || normalized.includes('nhan') || 
          normalized.includes('emp') || normalized.includes('staff')))) {
      return 'ma';
    }

    if (normalized.includes('ten') || normalized.includes('name')) return 'ten';
    if (normalized === 'ca' || normalized.includes('shift')) return 'ca';

    if (normalized.includes('so xe') || normalized.includes('bien so') ||
        normalized.includes('license') || normalized.includes('vehicle') ||
        normalized.includes('bsx')) {
      return 'soxe';
    }

    if (normalized.includes('chuc vu') || normalized.includes('position') ||
        normalized.includes('job title')) {
      return 'chuc';
    }

    if (normalized.includes('gio vao') || normalized.includes('checkin') ||
        normalized === 'in' || normalized.includes('bat dau')) {
      return 'vao';
    }

    if (normalized.includes('gio ra') || normalized.includes('checkout') ||
        normalized === 'out' || normalized.includes('ket thuc')) {
      return 'ra';
    }

    if (normalized.includes('ghi chu') || normalized === 'note') return 'ghichu';
    if (normalized.includes('vi tri') || normalized.includes('location') ||
        normalized.includes('gps') || normalized.includes('lat')) {
      return 'vitri';
    }

    if (normalized === '#' || normalized === 'hash') return 'sharp';

    return normalized;
  }

  /**
   * Build header index map: maps column keys to their positions
   * Returns object like {ngay: 0, ma: 1, ten: 2, ...}
   */
  function headerIndexMap(headers) {
    const normalizedHeaders = (headers || []).map(h => norm(h));
    const indexMap = {
      ngay: -1, ma: -1, ten: -1, ca: -1, soxe: -1,
      chuc: -1, vao: -1, ra: -1, ghichu: -1, vitri: -1, sharp: -1
    };

    for (let i = 0; i < normalizedHeaders.length; i++) {
      const key = keyOf(normalizedHeaders[i]);
      if (key in indexMap && indexMap[key] < 0) {
        indexMap[key] = i;
      }
    }

    return indexMap;
  }

  /** Ensure headers array contains all standard columns */
  function ensureStdColumns(headers) {
    const existingKeys = headerIndexMap(headers);
    STD_HEADERS.forEach(header => {
      if (existingKeys[keyOf(header)] < 0) {
        headers.push(header);
      }
    });
  }

  /** Pad rows to match header length */
  function padRows(rows, length) {
    for (const row of rows) {
      if (row.length < length) {
        row.length = length;
        for (let i = 0; i < length; i++) {
          if (typeof row[i] === 'undefined') row[i] = '';
        }
      }
    }
  }

  // ==================== API & FILE I/O ====================

  /** Get current month file name from global state */
  function getMonthFileName() {
    const month = window.currentMonth || (new Date().getMonth() + 1);
    const year = window.currentYear || (new Date().getFullYear());
    return `Chamcong_${pad(month)}_${year}.json`;
  }

  /** Read file URL from config */
  const readUrl = (filename) => 
    window.API_URLS ? window.API_URLS.readUrl(filename) : `/filejson/${filename}`;

  /** Write file URL from config */
  const writeUrl = (filename) => 
    window.API_URLS ? window.API_URLS.writeUrl(filename) : `/api/filejson/${filename}`;

  /** Final data (SSOT) URL from config */
  const finalDataUrl = () => 
    window.API_URLS ? window.API_URLS.finalData() : '/filejson/final_data.json';

  /** API headers from config */
  const getApiHeaders = () => 
    typeof window.API_HEADERS === 'function' 
      ? window.API_HEADERS() 
      : { 'Content-Type': 'application/json;charset=UTF-8' };

  // ==================== MONTH FILE I/O ====================

  /** Read month attendance file, returns {headers, data} */
  async function readMonthFile() {
    try {
      const response = await fetch(readUrl(getMonthFileName()), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();

      // Support multiple formats
      const headers = Array.isArray(data?.headers) 
        ? data.headers.slice()
        : Array.isArray(data?.[0])
          ? data[0].slice()
          : STD_HEADERS.slice();

      const rows = Array.isArray(data?.data)
        ? data.data.slice()
        : Array.isArray(data?.[0])
          ? data.slice(1)
          : [];

      return { headers, rows };
    } catch (error) {
      console.warn('[readMonthFile]', error);
      return { headers: STD_HEADERS.slice(), rows: [] };
    }
  }

  /** Write month attendance file */
  async function writeMonthFile(dataset) {
    const body = JSON.stringify({ headers: dataset.headers, data: dataset.rows }, null, 2);
    const response = await fetch(writeUrl(getMonthFileName()), {
      method: 'PUT',
      headers: getApiHeaders(),
      body
    });

    if (!response.ok) {
      throw new Error(`WRITE_FAIL_${response.status}`);
    }

    return true;
  }

  // ==================== GEOLOCATION ====================

  let lastCoordinates = null;

  /** Request current location from device GPS */
  async function refreshLocation() {
    const locationStatusEl = $('locationStatus');

    if (!('geolocation' in navigator)) {
      if (locationStatusEl) {
        locationStatusEl.textContent = 'GPS không khả dụng';
      }
      await fallbackToIPLocation();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        lastCoordinates = {
          lat: +position.coords.latitude.toFixed(6),
          lng: +position.coords.longitude.toFixed(6),
          accuracy: position.coords.accuracy
        };
        console.log('[refreshLocation] GPS coords obtained', lastCoordinates);

        if (locationStatusEl) {
          const accuracyText = Math.round(position.coords.accuracy);
          locationStatusEl.textContent = `GPS sẵn sàng (±${accuracyText}m)`;
        }
      },
      async (error) => {
        if (locationStatusEl) {
          locationStatusEl.textContent = 'Không lấy được vị trí, dùng IP';
        }
        console.warn('[geolocation] error, falling back to IP', error?.message || error);
        await fallbackToIPLocation();
      },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: 10000 }
    );
  }

  /** Fallback: get location from IP */
  async function fallbackToIPLocation() {
    try {
      const response = await fetch('https://ipapi.co/json/');
      if (!response.ok) return;

      const info = await response.json();
      if (info.latitude && info.longitude) {
        lastCoordinates = {
          lat: +info.latitude.toFixed(6),
          lng: +info.longitude.toFixed(6),
          accuracy: null
        };
        console.log('[fallbackToIPLocation] coords from IP', lastCoordinates);

        const locationStatusEl = $('locationStatus');
        if (locationStatusEl) {
          locationStatusEl.textContent = `Vị trí IP: ${lastCoordinates.lat},${lastCoordinates.lng}`;
        }
      } else {
        console.warn('[fallbackToIPLocation] IP service did not return coords');
      }
    } catch (error) {
      console.warn('[geolocation] IP fallback failed', error?.message || error);
    }
  }

  window.refreshLocation = refreshLocation;

  // ==================== PAYLOAD & ROW BUILDING ====================

  /**
   * Build attendance payload from form inputs
   * @param {string} kind - 'in' or 'out'
   */
  function getFormPayload(kind) {
    const iso = nowLocalISO();
    const ymd = iso.slice(0, 10);
    const hms = iso.slice(11, 19);

    const cleanValue = (str) => String(str || '').replace(/\s+/g, ' ').trim();

    const payload = {
      ngay: `${ymd} ${hms}`,
      ngayYMD: ymd,
      maNV: cleanValue($('maNV')?.value),
      tenNV: cleanValue($('tenNV')?.value),
      ca: cleanValue($('ca')?.value),
      soXe: cleanValue($('soXe')?.value),
      chucVu: cleanValue($('chucVu')?.value),
      hash: cleanValue($('hash')?.value),
      ghiChu: cleanValue($('ghiChu')?.value),
      gioVao: kind === 'in' ? hms : '',
      gioRa: kind === 'out' ? hms : '',
      viTri: ''
    };

    if (lastCoordinates) {
      const accuracyText = lastCoordinates.accuracy != null 
        ? ` (±${Math.round(lastCoordinates.accuracy)}m)`
        : '';
      payload.viTri = `${lastCoordinates.lat},${lastCoordinates.lng}${accuracyText}`;
    } else {
      console.warn('[getFormPayload] no coordinates available, payload.viTri will be empty');
    }
    console.log('[getFormPayload] payload viTri =', payload.viTri);

    return payload;
  }

  /**
   * Build row array from payload using header index map
   */
  function buildRowByMap(headers, payload) {
    ensureStdColumns(headers);
    const indexMap = headerIndexMap(headers);
    const row = new Array(headers.length).fill('');

    if (indexMap.ngay >= 0) row[indexMap.ngay] = payload.ngay;
    if (indexMap.ma >= 0) row[indexMap.ma] = payload.maNV;
    if (indexMap.ten >= 0) row[indexMap.ten] = payload.tenNV;
    if (indexMap.ca >= 0) row[indexMap.ca] = payload.ca;
    if (indexMap.soxe >= 0) row[indexMap.soxe] = payload.soXe;
    if (indexMap.chuc >= 0) row[indexMap.chuc] = payload.chucVu;
    if (indexMap.vao >= 0) row[indexMap.vao] = payload.gioVao;
    if (indexMap.ra >= 0) row[indexMap.ra] = payload.gioRa;
    if (indexMap.ghichu >= 0) row[indexMap.ghichu] = payload.ghiChu;
    if (indexMap.vitri >= 0) row[indexMap.vitri] = payload.viTri;
    if (indexMap.sharp >= 0) row[indexMap.sharp] = payload.hash;

    return row;
  }

  // ==================== STRICT CHECKOUT MATCHING ====================

  /**
   * Create matcher function for checkout
   * Core fields: date, employee code, shift (name & vehicle are verification only)
   * Avoids false negatives if hash or vehicle changed mid-day
   */
  function makeStrictMatcher(headers, payload) {
    const indexMap = headerIndexMap(headers);
    const normalizedName = norm(payload.tenNV);

    // compute acceptable dates: today and the previous day to handle
    // check-outs that occur after midnight for a late shift.
    const prevYMD = (() => {
      if (!payload.ngayYMD) return null;
      const d = new Date(payload.ngayYMD);
      d.setDate(d.getDate() - 1);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${dd}`;
    })();
    const allowedDates = [payload.ngayYMD];
    if (prevYMD) allowedDates.push(prevYMD);

    return function(row) {
      if (!row) return false;

      // ===== CORE FIELDS (must match) =====
      // Date must match one of the allowed values
      if (indexMap.ngay >= 0) {
        const rowDate = toYMD(row[indexMap.ngay]);
        if (!allowedDates.includes(rowDate)) {
          console.debug('[makeStrictMatcher] Date mismatch:', { rowDate, payloadDates: allowedDates });
          return false;
        }
        if (rowDate === prevYMD) {
          console.log('[makeStrictMatcher] Matching previous-day row for checkout');
        }
      }

      // Employee code must match
      if (indexMap.ma >= 0) {
        const rowMa = String(row[indexMap.ma] || '').trim();
        if (rowMa !== payload.maNV) {
          console.debug('[makeStrictMatcher] Ma NV mismatch:', { rowMa, payloadMa: payload.maNV });
          return false;
        }
      }

      // Shift must match (critical for same employee doing multiple shifts)
      if (indexMap.ca >= 0) {
        const rowCa = String(row[indexMap.ca] || '').trim();
        if (rowCa !== payload.ca) {
          console.debug('[makeStrictMatcher] Ca mismatch:', { rowCa, payloadCa: payload.ca });
          return false;
        }
      }

      // ===== VERIFICATION FIELDS (log mismatch but don't fail) =====
      // Employee name mismatch → log warning
      if (indexMap.ten >= 0 && norm(row[indexMap.ten]) !== normalizedName) {
        console.warn('[makeStrictMatcher] Name mismatch:', {
          rowName: String(row[indexMap.ten] || ''),
          payloadName: payload.tenNV
        });
      }

      // ===== CHECKOUT AVAILABILITY =====
      // No existing checkout time
      if (indexMap.ra >= 0) {
        const rowRa = String(row[indexMap.ra] || '').trim();
        if (rowRa) {
          console.debug('[makeStrictMatcher] Already has checkout:', rowRa);
          return false;
        }
      }

      // Must have checkin time
      if (indexMap.vao >= 0) {
        const rowVao = String(row[indexMap.vao] || '').trim();
        if (!rowVao) {
          console.debug('[makeStrictMatcher] No checkin time found');
          return false;
        }
      }

      console.log('[makeStrictMatcher] ✓ Match found!', { rowData: row });
      return true;
    };
  }

  // ==================== RECENT EMPLOYEE DATA ====================

  const RECENT_STORAGE_KEY = 'cc:recentByMaNV:datalist';

  /**
   * Get all recent data from localStorage
   */
  function getRecentData() {
    try {
      return JSON.parse(localStorage.getItem(RECENT_STORAGE_KEY) || '{}') || {};
    } catch (error) {
      return {};
    }
  }

  /**
   * Save recent form values for employee code
   */
  function saveRecentForMa(maNV, formData) {
    if (!maNV) return;

    const recent = getRecentData();
    recent[maNV] = Object.assign({}, recent[maNV] || {}, formData, { at: Date.now() });
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(recent));
  }

  /**
   * Load recent form values for employee code
   */
  function loadRecentForMa(maNV) {
    const recent = getRecentData();
    return recent[maNV] || null;
  }

  // ==================== CHECK-IN / CHECK-OUT ====================

  /**
   * Employee check-in
   */
  async function doCheckIn() {
    const payload = getFormPayload('in');

    // Validate required fields
    if (!payload.maNV) {
      alert('Nhập Mã NV');
      $('maNV')?.focus();
      return;
    }
    if (!payload.tenNV) {
      alert('Nhập Họ tên');
      $('tenNV')?.focus();
      return;
    }
    if (!payload.ca) {
      alert('Chọn Ca');
      $('ca')?.focus();
      return;
    }

    try {
      const dataset = await readMonthFile();
      ensureStdColumns(dataset.headers);
      padRows(dataset.rows, dataset.headers.length);

      // Add new checkin row
      dataset.rows.push(buildRowByMap(dataset.headers, payload));
      await writeMonthFile(dataset);

      // Save recent values for quick refill
      saveRecentForMa(payload.maNV, {
        soXe: payload.soXe,
        ca: payload.ca,
        hash: payload.hash,
        chucVu: payload.chucVu
      });

      showStatus('Check-in thành công', 'success');
      // Keep form for quick checkout
    } catch (error) {
      console.error('[doCheckIn]', error);
      showStatus('Lỗi check-in', 'error');
      throw error;
    }
  }

  /**
   * Employee check-out
   */
  async function doCheckOut() {
    const payload = getFormPayload('out');

    // Validate required fields
    if (!payload.maNV) {
      alert('Nhập Mã NV');
      $('maNV')?.focus();
      return;
    }
    if (!payload.tenNV) {
      alert('Nhập Họ tên');
      $('tenNV')?.focus();
      return;
    }
    if (!payload.ca) {
      alert('Chọn Ca');
      $('ca')?.focus();
      return;
    }

    try {
      const dataset = await readMonthFile();
      ensureStdColumns(dataset.headers);
      padRows(dataset.rows, dataset.headers.length);

      const indexMap = headerIndexMap(dataset.headers);
      
      console.log('[doCheckOut] Dataset Info:', {
        headersCount: dataset.headers.length,
        headers: dataset.headers,
        rowsCount: dataset.rows.length,
        indexMap
      });

      console.log('[doCheckOut] Payload to match:', {
        maNV: payload.maNV,
        tenNV: payload.tenNV,
        ca: payload.ca,
        ngayYMD: payload.ngayYMD,
        gioRa: payload.gioRa
      });

      const strictMatcher = makeStrictMatcher(dataset.headers, payload);

      // Strict match: find exact same day/employee/shift with no checkout yet
      let foundIndex = -1;
      for (let i = dataset.rows.length - 1; i >= 0; i--) {
        const row = dataset.rows[i];
        if (strictMatcher(row)) {
          foundIndex = i;
          console.log('[doCheckOut] Found strict match at row', i, ':', row);
          break;
        }
      }

      // If strict match failed, try relaxed fallback
      if (foundIndex < 0) {
        console.log('[doCheckOut] Strict match failed, trying relaxed fallback...');
        const candidates = [];

        for (let i = dataset.rows.length - 1; i >= 0; i--) {
          const row = dataset.rows[i];
          if (!row) continue;

          // Must be same employee
          if (indexMap.ma >= 0 && String(row[indexMap.ma] || '').trim() !== payload.maNV) continue;
          // Date may be today or previous day (handle overnight checkout)
          if (indexMap.ngay >= 0) {
            const rowDate = toYMD(row[indexMap.ngay]);
            const prevYMD = (() => {
              const d = new Date(payload.ngayYMD);
              d.setDate(d.getDate() - 1);
              const y = d.getFullYear();
              const m = String(d.getMonth() + 1).padStart(2, '0');
              const dd = String(d.getDate()).padStart(2, '0');
              return `${y}-${m}-${dd}`;
            })();
            if (rowDate !== payload.ngayYMD && rowDate !== prevYMD) {
              continue;
            }
            if (rowDate === prevYMD) {
              console.log('[doCheckOut] relaxed candidate is previous-day row at index', i);
            }
          }

          // Must have no checkout yet
          if (indexMap.ra >= 0 && String(row[indexMap.ra] || '').trim()) {
            console.debug('[doCheckOut] Row', i, 'already has checkout:', row[indexMap.ra]);
            continue;
          }

          // Must have checkin time
          if (indexMap.vao >= 0 && !String(row[indexMap.vao] || '').trim()) {
            console.debug('[doCheckOut] Row', i, 'has no checkin time');
            continue;
          }

          console.log('[doCheckOut] Found relaxed candidate at row', i, ':', row);
          candidates.push(i);
        }

        console.log('[doCheckOut] Total relaxed candidates:', candidates.length);

        if (candidates.length > 0) {
          const chosenIndex = candidates[0]; // latest matching row
          if (indexMap.ra >= 0) {
            dataset.rows[chosenIndex][indexMap.ra] = payload.gioRa;
          }
          await writeMonthFile(dataset);
          clearForm();
          showStatus('Check-out thành công (relaxed match)', 'success');
          return;
        }

        // Diagnostics: log what was searched for vs what exists
        const prevYMD = (() => {
          const d = new Date(payload.ngayYMD);
          d.setDate(d.getDate() - 1);
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          return `${y}-${m}-${dd}`;
        })();
        console.warn('[doCheckOut] ❌ No strict match and no relaxed candidate. Criteria:', {
          maNV: payload.maNV,
          tenNV: payload.tenNV,
          ca: payload.ca,
          ngayYMD: payload.ngayYMD,
          prevYMD,
          soXe: payload.soXe,
          hash: payload.hash
        });

        console.warn('[doCheckOut] Checking all rows for debugging:');
        dataset.rows.slice(-20).forEach((row, idx) => {
          const actualRowIdx = dataset.rows.length - 20 + idx;
          console.log(`  Row ${actualRowIdx}:`, {
            date: row[indexMap.ngay] || '-',
            maNV: row[indexMap.ma] || '-',
            tenNV: row[indexMap.ten] || '-',
            ca: row[indexMap.ca] || '-',
            checkinTime: row[indexMap.vao] || '-',
            checkoutTime: row[indexMap.ra] || '-',
            fullRow: row
          });
        });

        const lastRows = dataset.rows.slice(-10).map(row =>
          dataset.headers
            .map((header, idx) => `${header}: ${String(row[idx] || '').slice(0, 30)}`)
            .join(' | ')
        );
        console.warn('[doCheckOut] Last 10 rows:\n' + lastRows.join('\n'));

        showStatus('Không tìm thấy dòng check-in khớp 100% để ghi Giờ ra. Mở console để xem chi tiết.', 'error');
        return;
      }

      // Found exact match: update checkout time
      if (indexMap.ra >= 0) {
        dataset.rows[foundIndex][indexMap.ra] = payload.gioRa;
      }
      await writeMonthFile(dataset);

      clearForm();
      showStatus('Check-out thành công', 'success');
    } catch (error) {
      console.error('[doCheckOut]', error);
      showStatus('Lỗi check-out', 'error');
      throw error;
    }
  }

  /**
   * Submit attendance (checkin or checkout)
   */
  async function submitAttendance(type) {
    try {
      // refresh location immediately before sending payload so that
      // lastCoordinates is as current as possible (and we can show
      // status in the badge). If the call fails we'll still continue
      // with whatever value we have (possibly null).
      await refreshLocation().catch(err => {
        console.warn('[submitAttendance] refreshLocation error', err);
      });

      const message = type === 'checkin' ? 'Đang check-in…' : 'Đang check-out…';
      showStatus(message, 'info');

      if (type === 'checkin') {
        await doCheckIn();
      } else {
        await doCheckOut();
      }
    } catch (error) {
      console.error('[submitAttendance]', error);
      showStatus('Lỗi ghi dữ liệu', 'error');
    }
  }

  window.submitAttendance = submitAttendance;

  // ==================== DATALIST & SUGGESTIONS ====================

  const EMPLOYEE_INFO = new Map(); // maNV -> {tenNV, chucVu, soXe}
  let EMPLOYEE_NAMES_SET = new Set();

  /**
   * Populate HTML datalist element
   */
  function populateDatalist(elementId, items) {
    const datalistEl = $(elementId);
    if (!datalistEl) return;

    datalistEl.innerHTML = items
      .map(item => {
        const label = item.label ? ` label="${item.label}"` : '';
        return `<option value="${item.value}"${label}></option>`;
      })
      .join('');
  }

  /**
   * Set form control value, optionally forcing override
   */
  function setControlValue(elementId, value, force = true) {
    const el = $(elementId);
    if (!el) return;

    if (force || !el.value) {
      el.value = value || '';
    }
  }

  /**
   * Auto-fill form fields when employee code (maNV) is selected
   */
  function fillFromMaNV({ force = true } = {}) {
    const maNV = ($('maNV')?.value || '').trim();
    const info = EMPLOYEE_INFO.get(maNV);
    if (!info) return;

    setControlValue('tenNV', info.tenNV, force);
    setControlValue('chucVu', info.chucVu, force);
    setControlValue('soXe', info.soXe, force);

    // Restore recent shift & hash if fields are empty
    const recent = loadRecentForMa(maNV);
    if (recent) {
      const caEl = $('ca');
      const hashEl = $('hash');
      if (caEl && !caEl.value) caEl.value = recent.ca || '';
      if (hashEl && !hashEl.value) hashEl.value = recent.hash || '';
    }
  }

  /**
   * Attach input listeners for auto-fill and validation
   */
  function attachAutoFill() {
    const maNVEl = $('maNV');
    if (!maNVEl) return;

    // Auto-fill on maNV change
    ['input', 'change', 'blur'].forEach(event => {
      maNVEl.addEventListener(event, () => fillFromMaNV({ force: true }));
    });

    // Name validation hint
    const hintEl = $('tenStatus');
    const tenNVEl = $('tenNV');
    if (hintEl && tenNVEl) {
      tenNVEl.addEventListener('input', () => {
        const inputName = tenNVEl.value.trim();
        if (!inputName) {
          hintEl.textContent = '';
          return;
        }

        const isValid = EMPLOYEE_NAMES_SET.has(norm(inputName));
        hintEl.textContent = isValid
          ? 'Tên tồn tại trong danh sách.'
          : 'Tên chưa khớp dữ liệu.';

        hintEl.classList.toggle('success', isValid);
        hintEl.classList.toggle('error', !isValid);
      });
    }
  }

  /**
   * Load employee and vehicle options from final_data.json (SSOT)
   */
  async function loadOptions() {
    showStatus('Đang tải danh sách nhân viên/xe…', 'info');

    try {
      const response = await fetch(finalDataUrl(), {
        cache: 'no-cache',
        headers: getApiHeaders()
      });

      if (!response.ok) {
        showStatus('Không tải được final_data.json', 'error');
        return;
      }

      const payload = await response.json();

      // Extract sheets by name
      const getSheet = (data, sheetNames) => {
        if (!data) return null;
        for (const name of sheetNames) {
          if (data[name]) return data[name];
        }
        if (Array.isArray(data.sheets)) {
          const found = data.sheets.find(sheet =>
            sheetNames.some(name => norm(sheet?.name) === norm(name))
          );
          if (found) return found;
        }
        return null;
      };

      const employeeSheet = getSheet(payload, [
        'nhanvien', 'Nhanvien', 'Nhân viên', 'employees'
      ]);
      const vehicleSheet = getSheet(payload, [
        'phuongtien', 'Phuongtien', 'Phương tiện', 'vehicles'
      ]);

      // Extract headers and data from sheet structure
      const parseSheet = (sheet) => {
        if (!sheet) return { header: null, rows: null };

        let header = sheet.headers || sheet.header;
        let rows = sheet.data || sheet.rows;

        if (!header && Array.isArray(sheet) && sheet.length) {
          header = sheet[0];
          rows = sheet.slice(1);
        }

        return { header, rows };
      };

      const { header: employeeHeaders, rows: employeeRows } = parseSheet(employeeSheet);
      const { header: vehicleHeaders, rows: vehicleRows } = parseSheet(vehicleSheet);

      const vehicleSet = new Set();

      // ===== Process Employee Sheet =====
      if (Array.isArray(employeeHeaders) && Array.isArray(employeeRows)) {
        const normalizedHeaders = employeeHeaders.map(h => norm(h));

        // Find column indices with flexible matching
        const findColumnIndex = (names, fuzzyType) => {
          for (let i = 0; i < normalizedHeaders.length; i++) {
            for (const name of names) {
              const normName = norm(name);
              if (normalizedHeaders[i] === normName || normalizedHeaders[i].includes(normName)) {
                return i;
              }
            }
          }

          // Fallback fuzzy matching
          if (fuzzyType === 'ma') {
            for (let i = 0; i < normalizedHeaders.length; i++) {
              const h = normalizedHeaders[i];
              if (h.includes('ma') && (
                h.includes('nv') || h.includes('nhan') || 
                h.includes('emp') || h.includes('staff') || h.includes('code')
              )) return i;
            }
          }

          if (fuzzyType === 'ten') {
            for (let i = 0; i < normalizedHeaders.length; i++) {
              const h = normalizedHeaders[i];
              if (h.includes('ten') || h.includes('name')) return i;
            }
          }

          return -1;
        };

        const maNVIndex = findColumnIndex([
          'Mã NV', 'ma nv', 'manv', 'msnv', 'employee id', 'emp id',
          'staff id', 'code'
        ], 'ma');

        const tenNVIndex = findColumnIndex([
          'Tên nhân viên', 'ten nhan vien', 'ten nv', 'ho ten',
          'name', 'full name', 'employee name'
        ], 'ten');

        const chucVuIndex = findColumnIndex([
          'Chức vụ', 'chuc vu', 'position', 'job title'
        ]);

        const soXeIndex = findColumnIndex([
          'Số xe', 'so xe', 'bien so', 'license', 'vehicle number', 'bsx'
        ]);

        // Populate employee info
        for (const row of employeeRows) {
          if (!Array.isArray(row)) continue;

          const maNV = maNVIndex >= 0 ? String(row[maNVIndex] || '').trim() : '';
          if (!maNV) continue;

          const tenNV = tenNVIndex >= 0 ? String(row[tenNVIndex] || '').trim() : '';
          const chucVu = chucVuIndex >= 0 ? String(row[chucVuIndex] || '').trim() : '';
          const soXe = soXeIndex >= 0 ? String(row[soXeIndex] || '').trim() : '';

          const existing = EMPLOYEE_INFO.get(maNV) || {};
          EMPLOYEE_INFO.set(maNV, {
            tenNV: tenNV || existing.tenNV || '',
            chucVu: chucVu || existing.chucVu || '',
            soXe: soXe || existing.soXe || ''
          });

          if (soXe) vehicleSet.add(soXe);
        }
      }

      // ===== Process Vehicle Sheet (if available) =====
      if (Array.isArray(vehicleHeaders) && Array.isArray(vehicleRows)) {
        const normalizedHeaders = vehicleHeaders.map(h => norm(h));
        const soXeIndex = normalizedHeaders.findIndex(h =>
          h.includes('so xe') || h.includes('bien so') || h.includes('license') ||
          h.includes('vehicle') || h.includes('bsx')
        );

        if (soXeIndex >= 0) {
          for (const row of vehicleRows) {
            if (!Array.isArray(row)) continue;
            const soXe = String(row[soXeIndex] || '').trim();
            if (soXe) vehicleSet.add(soXe);
          }
        }
      }

      // ===== Populate Datalists =====
      const maNVOptions = Array.from(EMPLOYEE_INFO.entries()).map(([maNV, info]) => ({
        value: maNV,
        label: info.tenNV ? `${maNV} - ${info.tenNV}` : maNV
      }));
      populateDatalist('dsMaNV', maNVOptions);

      const soXeOptions = Array.from(vehicleSet)
        .sort((a, b) => a.localeCompare(b, 'vi'))
        .map(vehicle => ({ value: vehicle }));
      populateDatalist('dsSoXe', soXeOptions);

      // ===== Build Name Set for Validation =====
      EMPLOYEE_NAMES_SET = new Set(
        Array.from(EMPLOYEE_INFO.values())
          .map(info => norm(info.tenNV))
          .filter(Boolean)
      );

      showStatus(
        `Đã nạp ${EMPLOYEE_INFO.size} nhân viên • ${vehicleSet.size} số xe từ final_data.json`,
        'success'
      );
    } catch (error) {
      console.error('[loadOptions]', error);
      showStatus('Lỗi tải danh sách', 'error');
    }
  }

  // ==================== FORM MANAGEMENT ====================

  /** Clear all form inputs and reset focus */
  function clearForm() {
    const formFields = ['maNV', 'tenNV', 'chucVu', 'soXe', 'ca', 'hash', 'ghiChu'];

    for (const fieldId of formFields) {
      const el = $(fieldId);
      if (!el) continue;

      if (el.tagName === 'SELECT') {
        el.value = '';
      } else {
        el.value = '';
      }
    }

    $('maNV')?.focus();
  }

  // ==================== INITIALIZATION ====================

  /**
   * Initialize attendance module
   * Call this after DOM is ready
   */
  async function initChamCong() {
    try {
      // Request location first
      await refreshLocation();

      // Load employee/vehicle data from final_data.json
      await loadOptions();

      // Auto-fill support
      attachAutoFill();

      // Check if user is logged in: pre-fill and lock
      const loggedUser = getLoggedUser();
      if (loggedUser && loggedUser.ma_nv) {
        setControlValue('maNV', loggedUser.ma_nv, true);
        setControlValue('tenNV', loggedUser.ten_dang_nhap || loggedUser.ten_nv || '', true);

        const maNVEl = $('maNV');
        const tenNVEl = $('tenNV');

        if (maNVEl) maNVEl.readOnly = true;
        if (tenNVEl) tenNVEl.readOnly = true;
      }

      showStatus('Sẵn sàng chấm công', 'success');
    } catch (error) {
      console.error('[initChamCong]', error);
      showStatus('Lỗi khởi tạo', 'error');
    }
  }

  window.initChamCong = initChamCong;


})();
