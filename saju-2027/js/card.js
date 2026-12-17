/* ============================================================================
 * 정미 사주 — 결과 카드(이미지) 생성
 * 1080 x 1350 PNG. 이름·생년월일·사주 여덟 글자·2027 핵심 운세만 담는다.
 * ==========================================================================*/
(function (global) {
  'use strict';

  var W = 1080, H = 1350;
  var SERIF = "'Noto Serif KR','Nanum Myeongjo','Apple SD Gothic Neo','Malgun Gothic',serif";
  var SANS = "'Pretendard','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
  var COLORS = { 목: '#4c7a5b', 화: '#b04a3a', 토: '#b08a4f', 금: '#8a8f98', 수: '#3f5e7a' };
  var STEM_ELEM = { '甲': '목', '乙': '목', '丙': '화', '丁': '화', '戊': '토', '己': '토', '庚': '금', '辛': '금', '壬': '수', '癸': '수' };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var words = String(text).split(' ');
    var line = '';
    var lines = [];
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = words[i];
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/.$/, '…');
    }
    lines.forEach(function (l, idx) { ctx.fillText(l, x, y + idx * lineHeight); });
    return lines.length;
  }

  function render(r, C, CFG) {
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    var name = r.input.name ? r.input.name + '님' : '나의 사주';
    var seun = r.seun;
    var seunText = (C.seun && C.seun[seun.stemSipsin]) || {};
    var stemInfo = (C.stems && C.stems[r.dayMaster.hanja]) || {};

    /* 배경 */
    ctx.fillStyle = '#f6f0e2';
    ctx.fillRect(0, 0, W, H);
    var grad = ctx.createRadialGradient(W * 0.15, 0, 40, W * 0.15, 0, 720);
    grad.addColorStop(0, 'rgba(176,138,79,0.16)');
    grad.addColorStop(1, 'rgba(176,138,79,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    /* 테두리 */
    ctx.strokeStyle = 'rgba(176,138,79,0.55)';
    ctx.lineWidth = 2;
    roundRect(ctx, 34, 34, W - 68, H - 68, 22);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(176,138,79,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, 46, 46, W - 92, H - 92, 16);
    ctx.stroke();

    /* 상단 씰 */
    ctx.fillStyle = '#1a1712';
    roundRect(ctx, W / 2 - 52, 92, 104, 52, 8);
    ctx.fill();
    ctx.fillStyle = '#d9c193';
    ctx.font = '600 26px ' + SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('丁未', W / 2, 119);

    /* 제목 */
    ctx.fillStyle = '#a4452f';
    ctx.font = '700 34px ' + SERIF;
    ctx.fillText('2027 정미년 신년운세', W / 2, 196);

    ctx.fillStyle = '#1a1712';
    ctx.font = '700 46px ' + SERIF;
    ctx.fillText(name, W / 2, 258);

    ctx.fillStyle = '#7c7365';
    ctx.font = '400 22px ' + SANS;
    var when = r.solar.text + (r.input.hourKnown ? ' ' + pad2(r.input.hour) + ':' + pad2(r.input.minute) : ' 시각 모름');
    ctx.fillText(when + ' · ' + (r.input.gender === 'f' ? '여성' : '남성'), W / 2, 298);

    /* 사주 원국 */
    var pillars = r.pillars.filter(function (p) { return p.stem !== null; }).slice().reverse(); // 년 월 일 시
    var count = pillars.length;
    var boxW = count === 4 ? 196 : 210;
    var gap = 18;
    var totalW = boxW * count + gap * (count - 1);
    var startX = (W - totalW) / 2;
    var topY = 356;

    pillars.forEach(function (p, i) {
      var x = startX + i * (boxW + gap);
      ctx.fillStyle = p.pos === 'day' ? '#fdf6ef' : '#fffdf8';
      roundRect(ctx, x, topY, boxW, 276, 14);
      ctx.fill();
      ctx.strokeStyle = p.pos === 'day' ? 'rgba(164,69,47,0.55)' : 'rgba(226,217,198,1)';
      ctx.lineWidth = p.pos === 'day' ? 2 : 1;
      ctx.stroke();

      ctx.fillStyle = '#7c7365';
      ctx.font = '400 20px ' + SANS;
      ctx.fillText(p.label, x + boxW / 2, topY + 38);

      var ss = p.pos === 'day' ? '일간' : (r.sipsin.list.filter(function (s) { return s.pos === p.pos && s.where === '천간'; })[0] || {}).sipsin || '';
      ctx.fillStyle = '#b08a4f';
      ctx.font = '400 20px ' + SANS;
      ctx.fillText(ss, x + boxW / 2, topY + 70);

      ctx.fillStyle = '#1a1712';
      ctx.font = '700 62px ' + SERIF;
      ctx.fillText(p.ganzhi[0], x + boxW / 2, topY + 128);
      ctx.fillStyle = '#3d372e';
      ctx.fillText(p.ganzhi[1], x + boxW / 2, topY + 190);

      ctx.fillStyle = '#7c7365';
      ctx.font = '400 19px ' + SANS;
      ctx.fillText(r.unsung[p.pos] || '', x + boxW / 2, topY + 254);
    });

    /* 일간 요약 */
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1a1712';
    ctx.font = '600 26px ' + SERIF;
    ctx.fillText(r.dayMaster.hanja + ' ' + r.dayMaster.element + ' · ' + r.gyeokguk + ' · ' + r.strength.label, W / 2, 664);

    ctx.fillStyle = '#7c7365';
    ctx.font = '400 21px ' + SANS;
    var traits = (stemInfo.image || '') + (stemInfo.keyword ? ' · ' + stemInfo.keyword : '');
    wrapText(ctx, traits, W / 2, 696, W - 200, 30, 1);

    /* 오행 */
    var oh = r.ohaeng.scores;
    var barX = 200, barW = 620, barY = 742;
    oh.forEach(function (s, i) {
      var y = barY + i * 42;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#3d372e';
      ctx.font = '400 22px ' + SANS;
      ctx.fillText(s.hanja + ' ' + s.element, 120, y + 8);

      ctx.fillStyle = '#e6dcc6';
      roundRect(ctx, barX, y, barW, 16, 8);
      ctx.fill();
      ctx.fillStyle = COLORS[s.element];
      var w = Math.max(12, barW * (s.percent / 100));
      roundRect(ctx, barX, y, w, 16, 8);
      ctx.fill();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#7c7365';
      ctx.font = '400 20px ' + SANS;
      ctx.fillText(s.percent.toFixed(0) + '%', W - 120, y + 8);
    });

    /* 세운 */
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(176,138,79,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(120, 970);
    ctx.lineTo(W - 120, 970);
    ctx.stroke();

    ctx.fillStyle = '#b08a4f';
    ctx.font = '500 22px ' + SANS;
    ctx.fillText('2027 정미년 · ' + seun.stemSipsin, W / 2, 1006);

    ctx.fillStyle = '#1a1712';
    ctx.font = '700 40px ' + SERIF;
    wrapText(ctx, seunText.headline || '', W / 2, 1052, W - 200, 50, 2);

    ctx.fillStyle = '#3d372e';
    ctx.font = '400 23px ' + SANS;
    var firstLine = (seunText.summary || '').split('. ')[0];
    if (firstLine && firstLine.slice(-1) !== '.') firstLine += '.';
    wrapText(ctx, firstLine || seunText.key || '', W / 2, 1118, W - 220, 36, 2);

    /* 점수 3개 */
    var scores = [
      ['재물', seun.scores.money],
      ['연애', seun.scores.love],
      ['직업', seun.scores.work]
    ];
    scores.forEach(function (s, i) {
      var cx = W / 2 + (i - 1) * 220;
      ctx.fillStyle = '#1a1712';
      ctx.font = '700 34px ' + SERIF;
      ctx.fillText(String(s[1]) + '점', cx, 1206);
      ctx.fillStyle = '#7c7365';
      ctx.font = '400 19px ' + SANS;
      ctx.fillText(s[0], cx, 1234);
    });

    /* 하단 */
    ctx.fillStyle = '#1a1712';
    ctx.font = '600 24px ' + SERIF;
    ctx.fillText('정미 사주', W / 2, 1282);
    ctx.fillStyle = '#7c7365';
    ctx.font = '400 18px ' + SANS;
    var domain = (CFG.site && CFG.site.domain) || 'saju';
    ctx.fillText(domain + ' · 무료 만세력 사주', W / 2, 1308);

    return canvas;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  global.SajuCard = { render: render, width: W, height: H };
})(typeof globalThis !== 'undefined' ? globalThis : this);
