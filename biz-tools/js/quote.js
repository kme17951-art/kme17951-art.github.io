/* 1분 사무실 — ① 견적서·거래명세서 생성기
 * 계산 · A4 미리보기(페이지 나눔) · 인쇄 · PNG(Canvas 200dpi) 저장
 * 외부 라이브러리 없이 순수 JS/Canvas로만 동작합니다.
 */
(function () {
  'use strict';

  /* A4 한 장 레이아웃 (mm) — 미리보기(CSS)와 PNG(Canvas)가 같은 값을 씁니다. */
  var LAYOUT = {
    pageW: 210,
    pageH: 297,
    margin: 14,
    headH: 27,
    contHeadH: 8,
    partiesH: 32,
    theadH: 7,
    rowH: 9.4,
    sumH: 24,
    notesH: 20,
    footH: 6
  };
  var CONTENT_H = LAYOUT.pageH - LAYOUT.margin * 2; // 269mm
  var CAP = {
    firstFull: Math.floor((CONTENT_H - LAYOUT.headH - LAYOUT.partiesH - LAYOUT.theadH - LAYOUT.footH) / LAYOUT.rowH),
    firstLast: Math.floor((CONTENT_H - LAYOUT.headH - LAYOUT.partiesH - LAYOUT.theadH - LAYOUT.sumH - LAYOUT.notesH - LAYOUT.footH) / LAYOUT.rowH),
    nextFull: Math.floor((CONTENT_H - LAYOUT.contHeadH - LAYOUT.theadH - LAYOUT.footH) / LAYOUT.rowH),
    nextLast: Math.floor((CONTENT_H - LAYOUT.contHeadH - LAYOUT.theadH - LAYOUT.sumH - LAYOUT.notesH - LAYOUT.footH) / LAYOUT.rowH)
  };

  var DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  var SMALL = ['', '십', '백', '천'];
  var BIG = ['', '만', '억', '조', '경', '해', '자', '양', '구', '간', '정', '재', '극', '항하사', '아승기', '나유타', '불가사의', '무량대수'];

  function koreanAmount(n) {
    n = Math.floor(Math.abs(Number(n) || 0));
    if (!isFinite(n) || n === 0) return '영원정';
    var s;
    try { s = BigInt(n).toString(); } catch (e) { s = String(n); }
    if (!/^[0-9]+$/.test(s)) s = String(n);
    var groups = [];
    while (s.length > 0) { groups.push(s.slice(-4)); s = s.slice(0, -4); }
    var out = '';
    for (var gi = groups.length - 1; gi >= 0; gi--) {
      var g = groups[gi];
      if (Number(g) === 0) continue;
      var str = '';
      for (var i = 0; i < g.length; i++) {
        var d = Number(g[i]);
        if (!d) continue;
        str += DIGITS[d] + SMALL[g.length - 1 - i];
      }
      out += str + (BIG[gi] || '');
    }
    return out + '원정';
  }

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }

  function compute(data) {
    var rows = (data.items || []).map(function (it, idx) {
      var qty = num(it.qty);
      var unit = num(it.unit);
      return {
        no: idx + 1,
        name: it.name || '(품명 없음)',
        detail: it.detail || '',
        qty: qty,
        unit: unit,
        amount: Math.round(qty * unit)
      };
    });
    var sum = rows.reduce(function (a, r) { return a + r.amount; }, 0);
    var supply, vat, total;
    if (data.vatMode === 'include') {
      total = sum;
      supply = Math.round(total / 1.1);
      vat = total - supply;
    } else {
      supply = sum;
      vat = Math.round(supply * 0.1);
      total = supply + vat;
    }
    return { rows: rows, sum: sum, supply: supply, vat: vat, total: total, vatMode: data.vatMode === 'include' ? 'include' : 'exclude' };
  }

  /* 페이지 나눔: 마지막 장에 합계·비고가 들어갈 자리를 비워 둡니다. */
  function paginate(rows) {
    var pages = [];
    var i = 0;
    var firstPage = true;
    while (true) {
      var fullCap = firstPage ? CAP.firstFull : CAP.nextFull;
      var lastCap = firstPage ? CAP.firstLast : CAP.nextLast;
      var remaining = rows.length - i;
      if (remaining <= lastCap) {
        pages.push({ start: i, rows: rows.slice(i), first: firstPage, last: true });
        break;
      }
      pages.push({ start: i, rows: rows.slice(i, i + fullCap), first: firstPage, last: false });
      i += fullCap;
      firstPage = false;
    }
    return pages;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmt(n) {
    return (Math.round(num(n))).toLocaleString('ko-KR');
  }

  function fmtQty(q) {
    var n = num(q);
    if (Number.isInteger(n)) return n.toLocaleString('ko-KR');
    return String(Math.round(n * 100) / 100);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return iso;
    return m[1] + '. ' + Number(m[2]) + '. ' + Number(m[3]) + '.';
  }

  function docName(data) {
    return data.docType === 'invoice' ? '거래명세서' : '견적서';
  }

  function docEn(data) {
    return data.docType === 'invoice' ? 'STATEMENT OF TRANSACTION' : 'QUOTATION';
  }

  function partyRow(label, value) {
    if (!value) return '';
    return '<div class="p-row"><span class="p-key">' + esc(label) + '</span><span class="p-val">' + esc(value) + '</span></div>';
  }

  function pageHeadHtml(data, comp, pageNo, pageCount) {
    var meta = [];
    meta.push(['번호', data.number || '—']);
    meta.push(['작성일', fmtDate(data.date)]);
    if (data.docType !== 'invoice') meta.push(['유효기간', data.validUntil ? fmtDate(data.validUntil) + '까지' : '—']);
    var metaHtml = meta.map(function (m) {
      return '<div class="m-row"><span class="m-key">' + esc(m[0]) + '</span><span class="m-val">' + esc(m[1]) + '</span></div>';
    }).join('');

    return '' +
      '<header class="sheet-head">' +
        '<div class="sh-left">' +
          '<h2 class="doc-title">' + esc(docName(data)) + '</h2>' +
          '<p class="doc-en">' + esc(docEn(data)) + '</p>' +
        '</div>' +
        '<div class="doc-meta">' + metaHtml + '</div>' +
      '</header>';
  }

  function partiesHtml(data) {
    var s = data.supplier || {};
    var c = data.client || {};
    return '' +
      '<section class="parties">' +
        '<div class="party party-supplier">' +
          '<p class="party-label">공급자</p>' +
          partyRow('상호', s.name) +
          partyRow('대표', s.ceo) +
          partyRow('사업자번호', s.bizNo) +
          partyRow('연락처', s.phone) +
          partyRow('주소', s.address) +
          partyRow('계좌', s.bank) +
        '</div>' +
        '<div class="party party-client">' +
          '<p class="party-label">공급받는자</p>' +
          partyRow('상호', c.name) +
          partyRow('담당', c.contact) +
          partyRow('연락처', c.phone) +
          partyRow('주소', c.address) +
        '</div>' +
      '</section>';
  }

  function itemsHeadHtml() {
    return '<table class="items"><thead><tr>' +
      '<th class="c-no">No</th>' +
      '<th class="c-name">품명 및 내용</th>' +
      '<th class="c-qty">수량</th>' +
      '<th class="c-unit">단가</th>' +
      '<th class="c-amt">금액</th>' +
      '</tr></thead><tbody>';
  }

  function rowHtml(r) {
    var name = esc(r.name);
    var detail = r.detail ? '<span class="row-detail"> · ' + esc(r.detail) + '</span>' : '';
    return '<tr>' +
      '<td class="c-no">' + r.no + '</td>' +
      '<td class="c-name"><span class="row-name">' + name + '</span>' + detail + '</td>' +
      '<td class="c-qty">' + fmtQty(r.qty) + '</td>' +
      '<td class="c-unit">' + fmt(r.unit) + '</td>' +
      '<td class="c-amt">' + fmt(r.amount) + '</td>' +
      '</tr>';
  }

  function sumHtml(data, comp, pageCount, pageNo) {
    var notes = data.notes ? esc(data.notes).replace(/\n/g, '<br>') : '';
    return '<section class="sum-block">' +
        '<div class="sum-amount">' +
          '<span class="sum-word">일금</span>' +
          '<strong class="sum-kor">' + esc(koreanAmount(comp.total)) + '</strong>' +
          '<span class="sum-won">(₩' + fmt(comp.total) + ')</span>' +
        '</div>' +
        '<table class="sum-table">' +
          '<tr><th>공급가액</th><td>' + fmt(comp.supply) + '</td></tr>' +
          '<tr><th>부가세' + (comp.vatMode === 'include' ? ' <em>포함</em>' : '') + '</th><td>' + fmt(comp.vat) + '</td></tr>' +
          '<tr class="grand"><th>합계</th><td>' + fmt(comp.total) + '</td></tr>' +
        '</table>' +
      '</section>' +
      '<section class="notes">' +
        '<p class="notes-label">비고</p>' +
        '<p class="notes-body">' + (notes || '<span class="muted">—</span>') + '</p>' +
      '</section>';
  }

  function footHtml(data, pageNo, pageCount) {
    var s = data.supplier || {};
    var bits = [];
    if (s.name) bits.push(s.name);
    if (s.phone) bits.push(s.phone);
    if (data.docType !== 'invoice' && data.validUntil) bits.push('유효기간 ' + fmtDate(data.validUntil) + '까지');
    var left = esc(bits.join('  ·  '));
    return '<footer class="sheet-foot"><span>' + left + '</span><span class="pageno">' + pageNo + ' / ' + pageCount + '</span></footer>';
  }

  function renderPreview(container, data) {
    var comp = compute(data);
    var pages = paginate(comp.rows);
    var total = pages.length;
    var html = pages.map(function (pg, idx) {
      var pageNo = idx + 1;
      var head = pg.first ? pageHeadHtml(data, comp, pageNo, total) + partiesHtml(data) :
        '<header class="sheet-head sheet-head-cont"><div class="cont-title">' + esc(docName(data)) + ' <em>계속</em></div>' +
        '<div class="cont-no">' + esc(data.number || '') + '</div></header>';
      var tbody = pg.rows.map(rowHtml).join('');
      var sum = pg.last ? sumHtml(data, comp, total, pageNo) : '';
      return '<article class="sheet" data-page="' + pageNo + '" aria-label="' + esc(docName(data)) + ' ' + pageNo + '쪽">' +
        head +
        itemsHeadHtml() + tbody + '</tbody></table>' +
        sum +
        footHtml(data, pageNo, total) +
        '</article>';
    }).join('');
    var stack = container.querySelector('.sheet-stack');
    if (!stack) {
      container.innerHTML = '<div class="sheet-stack"></div>';
      stack = container.querySelector('.sheet-stack');
    }
    stack.innerHTML = html;
    return { pages: total, comp: comp };
  }

  /* ───────────────────────── PNG (Canvas, 200dpi) ───────────────────────── */
  var PPM = 200 / 25.4; // px per mm
  var C = {
    ink: '#12161F',
    sub: '#6B7280',
    faint: '#9CA3AF',
    line: '#D7DCE4',
    head: '#F5F7FA',
    accent: '#1B64F2'
  };
  var FONT_STACK = '"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo","AppleGothic",sans-serif';

  function mm(v) { return Math.round(v * PPM); }

  function setFont(ctx, sizeMm, weight) {
    ctx.font = (weight || 400) + ' ' + Math.round(sizeMm * PPM) + 'px ' + FONT_STACK;
  }

  function text(ctx, str, x, y, opt) {
    opt = opt || {};
    setFont(ctx, opt.size || 3.2, opt.weight || 400);
    ctx.fillStyle = opt.color || C.ink;
    ctx.textAlign = opt.align || 'left';
    ctx.textBaseline = opt.baseline || 'alphabetic';
    if (opt.maxWidth) {
      var s = String(str == null ? '' : str);
      while (s.length > 1 && ctx.measureText(s).width > opt.maxWidth) s = s.slice(0, -2) + '…';
      str = s;
    }
    ctx.fillText(String(str == null ? '' : str), x, y);
  }

  function wrap(ctx, str, maxWidth) {
    var lines = [];
    String(str).split('\n').forEach(function (para) {
      var line = '';
      for (var i = 0; i < para.length; i++) {
        var t = line + para[i];
        if (ctx.measureText(t).width > maxWidth && line) {
          lines.push(line);
          line = para[i];
        } else {
          line = t;
        }
      }
      lines.push(line);
    });
    return lines;
  }

  function hline(ctx, x1, y, x2, color, w) {
    ctx.beginPath();
    ctx.strokeStyle = color || C.line;
    ctx.lineWidth = w || Math.max(1, mm(0.2));
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
  }

  function vline(ctx, x, y1, y2, color, w) {
    ctx.beginPath();
    ctx.strokeStyle = color || C.line;
    ctx.lineWidth = w || Math.max(1, mm(0.2));
    ctx.moveTo(x, y1);
    ctx.lineTo(x, y2);
    ctx.stroke();
  }

  function drawHead(ctx, data, comp, x, y, w) {
    var isInv = data.docType === 'invoice';
    text(ctx, isInv ? '거래명세서' : '견적서', x, y + mm(11), { size: 10, weight: 700 });
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = Math.round(mm(0.6)) + 'px';
    text(ctx, isInv ? 'STATEMENT OF TRANSACTION' : 'QUOTATION', x + mm(0.4), y + mm(17.5), { size: 2.6, color: C.faint });
    ctx.restore();

    var metaRows = [['번호', data.number || '—'], ['작성일', fmtDate(data.date)]];
    if (!isInv) metaRows.push(['유효기간', data.validUntil ? fmtDate(data.validUntil) + '까지' : '—']);

    var rowH = mm(5.2);
    var top = y + mm(2);
    metaRows.forEach(function (m, i) {
      var yy = top + rowH * i + mm(3.4);
      text(ctx, m[0], x + w - mm(52), yy, { size: 2.7, color: C.sub, align: 'right' });
      text(ctx, m[1], x + w, yy, { size: 2.9, weight: 500, align: 'right' });
    });
    hline(ctx, x, y + mm(22), x + w, C.ink, Math.max(2, mm(0.5)));
  }

  function drawParty(ctx, box, label, rows, x, y, w, h) {
    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, mm(0.22));
    ctx.strokeRect(x, y, w, h);

    text(ctx, label, x + mm(3), y + mm(5), { size: 2.7, weight: 700, color: C.accent });

    var rowH = Math.min(mm(3.5), (h - mm(8)) / Math.max(rows.length, 1));
    var ry = y + mm(8.6);
    rows.forEach(function (r) {
      if (!r[1]) return;
      text(ctx, r[0], x + mm(3), ry, { size: 2.5, color: C.faint });
      text(ctx, r[1], x + mm(17), ry, { size: 2.8, maxWidth: w - mm(20) });
      ry += rowH;
    });
  }

  function colLayout(x, w) {
    var cols = [
      { key: 'no', w: 0.06 },
      { key: 'name', w: 0.46 },
      { key: 'qty', w: 0.12 },
      { key: 'unit', w: 0.18 },
      { key: 'amt', w: 0.18 }
    ];
    var acc = x;
    return cols.map(function (c) {
      var cw = w * c.w;
      var o = { key: c.key, x: acc, w: cw };
      acc += cw;
      return o;
    });
  }

  function drawTableHead(ctx, cols, y, w) {
    ctx.fillStyle = C.head;
    ctx.fillRect(cols[0].x, y, w, mm(LAYOUT.theadH));
    hline(ctx, cols[0].x, y, cols[0].x + w, C.line);
    hline(ctx, cols[0].x, y + mm(LAYOUT.theadH), cols[0].x + w, C.line);
    var labels = { no: 'No', name: '품명 및 내용', qty: '수량', unit: '단가', amt: '금액' };
    cols.forEach(function (c) {
      var numeric = c.key === 'qty' || c.key === 'unit' || c.key === 'amt';
      text(ctx, labels[c.key], numeric ? c.x + c.w - mm(2.5) : c.x + mm(2.5), y + mm(4.7), {
        size: 2.7, weight: 500, color: C.sub, align: numeric ? 'right' : 'left'
      });
    });
  }

  function drawRow(ctx, r, cols, y, w) {
    hline(ctx, cols[0].x, y + mm(LAYOUT.rowH), cols[0].x + w, C.line, Math.max(1, mm(0.16)));
    var base = y + mm(6.1);
    text(ctx, r.no, cols[0].x + mm(2.5), base, { size: 2.7, color: C.sub });
    var nameW = cols[1].w - mm(5);
    var detail = r.detail ? ' · ' + r.detail : '';
    setFont(ctx, 2.9, 500);
    var nameW2 = ctx.measureText(r.name).width;
    text(ctx, r.name, cols[1].x + mm(2.5), base, { size: 2.9, weight: 500, maxWidth: nameW });
    if (detail) {
      setFont(ctx, 2.5, 400);
      text(ctx, detail, cols[1].x + mm(2.5) + nameW2, base, { size: 2.5, color: C.sub, maxWidth: nameW - nameW2 });
    }
    text(ctx, fmtQty(r.qty), cols[2].x + cols[2].w - mm(2.5), base, { size: 2.9, align: 'right' });
    text(ctx, fmt(r.unit), cols[3].x + cols[3].w - mm(2.5), base, { size: 2.9, align: 'right' });
    text(ctx, fmt(r.amount), cols[4].x + cols[4].w - mm(2.5), base, { size: 2.9, weight: 500, align: 'right' });
  }

  function drawSum(ctx, data, comp, x, y, w) {
    var boxW = mm(78);
    var bx = x + w - boxW;
    var rowH = mm(5);
    var rows = [['공급가액', fmt(comp.supply)], ['부가세' + (comp.vatMode === 'include' ? ' 포함' : ''), fmt(comp.vat)]];
    rows.forEach(function (r, i) {
      var yy = y + mm(4.2) + rowH * i;
      text(ctx, r[0], bx + mm(3), yy, { size: 2.8, color: C.sub });
      text(ctx, r[1], x + w - mm(3), yy, { size: 2.9, align: 'right' });
    });
    hline(ctx, bx, y + mm(12.4), x + w, C.line);
    text(ctx, '합계', bx + mm(3), y + mm(18.4), { size: 3.4, weight: 700 });
    text(ctx, fmt(comp.total), x + w - mm(3), y + mm(18.4), { size: 4.4, weight: 700, color: C.accent, align: 'right' });

    /* 일금 */
    var aw = w - boxW - mm(4);
    ctx.strokeStyle = C.line;
    ctx.lineWidth = Math.max(1, mm(0.22));
    ctx.strokeRect(x, y, aw, mm(14));
    text(ctx, '일금', x + mm(3), y + mm(6), { size: 2.6, color: C.sub });
    text(ctx, koreanAmount(comp.total), x + mm(12), y + mm(6.4), { size: 3.2, weight: 700, maxWidth: aw - mm(15) });
    text(ctx, '(₩' + fmt(comp.total) + ')', x + mm(3), y + mm(11.4), { size: 2.6, color: C.sub });
  }

  function drawNotes(ctx, data, x, y, w) {
    text(ctx, '비고', x, y + mm(3.4), { size: 2.6, weight: 700, color: C.sub });
    if (!data.notes) return;
    setFont(ctx, 2.6, 400);
    var lines = wrap(ctx, data.notes, w - mm(14)).slice(0, 4);
    lines.forEach(function (ln, i) {
      text(ctx, ln, x + mm(12), y + mm(3.4) + mm(3.4) * i, { size: 2.6, color: C.ink });
    });
  }

  function drawFoot(ctx, data, pageNo, pageCount) {
    var x = mm(LAYOUT.margin);
    var y = mm(LAYOUT.pageH - LAYOUT.margin - LAYOUT.footH);
    var w = mm(LAYOUT.pageW - LAYOUT.margin * 2);
    hline(ctx, x, y, x + w, C.line);
    var s = data.supplier || {};
    var bits = [s.name, s.phone, s.email].filter(Boolean);
    text(ctx, bits.join('  ·  '), x, y + mm(4.2), { size: 2.5, color: C.faint });
    text(ctx, pageNo + ' / ' + pageCount, x + w, y + mm(4.2), { size: 2.5, color: C.faint, align: 'right' });
  }

  function drawPage(ctx, data, comp, pg, pageNo, pageCount) {
    var x = mm(LAYOUT.margin);
    var w = mm(LAYOUT.pageW - LAYOUT.margin * 2);
    var y = mm(LAYOUT.margin);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, mm(LAYOUT.pageW), mm(LAYOUT.pageH));

    if (pg.first) {
      drawHead(ctx, data, comp, x, y, w);
      var py = y + mm(LAYOUT.headH);
      var s = data.supplier || {};
      var c = data.client || {};
      var gap = mm(4);
      var boxW = (w - gap) / 2;
      drawParty(ctx, null, '공급자', [
        ['상호', s.name], ['대표', s.ceo], ['사업자', s.bizNo], ['연락처', s.phone], ['주소', s.address], ['계좌', s.bank]
      ], x, py, boxW, mm(LAYOUT.partiesH));
      drawParty(ctx, null, '공급받는자', [
        ['상호', c.name], ['담당', c.contact], ['연락처', c.phone], ['주소', c.address]
      ], x + boxW + gap, py, boxW, mm(LAYOUT.partiesH));
      y = py + mm(LAYOUT.partiesH) + mm(2);
    } else {
      text(ctx, docName(data) + ' 계속', x, y + mm(4.6), { size: 3, weight: 700, color: C.sub });
      text(ctx, data.number || '', x + w, y + mm(4.6), { size: 2.6, color: C.faint, align: 'right' });
      y = y + mm(LAYOUT.contHeadH);
      hline(ctx, x, y - mm(1.4), x + w, C.line);
    }

    var cols = colLayout(x, w);
    drawTableHead(ctx, cols, y, w);
    var ry = y + mm(LAYOUT.theadH);
    pg.rows.forEach(function (r) {
      drawRow(ctx, r, cols, ry, w);
      ry += mm(LAYOUT.rowH);
    });

    if (pg.last) {
      var sy = ry + mm(3);
      drawSum(ctx, data, comp, x, sy, w);
      drawNotes(ctx, data, x, sy + mm(LAYOUT.sumH) + mm(1), w);
    }
    drawFoot(ctx, data, pageNo, pageCount);
  }

  function buildCanvases(data, dpiScale) {
    var comp = compute(data);
    var pages = paginate(comp.rows);
    var scale = dpiScale || 1;
    return pages.map(function (pg, idx) {
      var cv = document.createElement('canvas');
      cv.width = Math.round(mm(LAYOUT.pageW) * scale);
      cv.height = Math.round(mm(LAYOUT.pageH) * scale);
      var ctx = cv.getContext('2d');
      if (scale !== 1) ctx.scale(scale, scale);
      drawPage(ctx, data, comp, pg, idx + 1, pages.length);
      return cv;
    });
  }

  function safeName(s) {
    return String(s || '').replace(/[\\/:*?"<>|\n\r\t]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
  }

  function pngFileName(data, pageNo, pageCount) {
    var base = docName(data) + '_' + safeName((data.client && data.client.name) || '고객');
    var d = (data.date || '').replace(/-/g, '') || '00000000';
    return base + '_' + d + (pageCount > 1 ? '_' + pageNo : '') + '.png';
  }

  function downloadAllPages(data) {
    var canvases = buildCanvases(data);
    var names = canvases.map(function (cv, i) { return pngFileName(data, i + 1, canvases.length); });
    var bytes = 0;
    canvases.forEach(function (cv, i) {
      var url = cv.toDataURL('image/png');
      bytes += Math.round((url.length - 'data:image/png;base64,'.length) * 0.75);
      var a = document.createElement('a');
      a.href = url;
      a.download = names[i];
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 4000);
    });
    return { pages: canvases.length, names: names, bytes: bytes, size: [canvases[0].width, canvases[0].height] };
  }

  window.BIZ_QUOTE = {
    LAYOUT: LAYOUT,
    CAP: CAP,
    compute: compute,
    paginate: paginate,
    koreanAmount: koreanAmount,
    renderPreview: renderPreview,
    buildCanvases: buildCanvases,
    downloadAllPages: downloadAllPages,
    pngFileName: pngFileName,
    fmt: fmt,
    fmtDate: fmtDate,
    docName: docName
  };
})();
