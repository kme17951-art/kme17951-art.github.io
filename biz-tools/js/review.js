/* 1분 사무실 — ② 리뷰 답글 생성기
 * 별점 · 업종 · 키워드 · 톤 조합으로 사장님 답글 3종을 즉시 만듭니다.
 * 문장은 js/data.js 의 문장 은행에서 조합하며, 서버 호출은 없습니다.
 */
(function () {
  'use strict';

  var D = window.BIZ_DATA;

  function bucketOf(rating) {
    if (rating >= 4) return 'high';
    if (rating === 3) return 'mid';
    return 'low';
  }

  /* 받침 유무에 따라 조사를 고릅니다 (한글 음절만 처리, 그 외는 뒤쪽 사용) */
  function josa(word, withFinal, withoutFinal) {
    var ch = String(word || '').slice(-1);
    var code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      return ((code - 0xAC00) % 28) === 0 ? withoutFinal : withFinal;
    }
    return withFinal;
  }

  function shopName(state) {    var ind = D.industries[state.industry] || D.industries.cafe;
    var name = (state.shop || '').trim();
    if (name) return name;
    return '저희 ' + ind.noun;
  }

  function fill(str, shop) {
    return str.replace(/\{shop\}/g, shop);
  }

  function build(state, seed, variant) {
    var ind = D.industries[state.industry] || D.industries.cafe;
    var bucket = bucketOf(state.rating);
    var tone = state.tone === 'witty' ? 'witty' : state.tone === 'sorry' ? 'sorry' : 'polite';
    var shop = shopName(state);
    var parts = [];

    var openers = (D.openers[bucket] && D.openers[bucket][tone]) || D.openers.high.polite;
    parts.push(fill(openers[(seed + variant) % openers.length], shop));

    var kws = (state.keywords || []).slice(0, 4);
    var praise = [];
    kws.forEach(function (id, idx) {
      var kw = (ind.keywords || []).filter(function (k) { return k.id === id; })[0];
      if (!kw) return;
      var lines = ind.lines[id] || [];
      if (!lines.length) return;
      if (state.rating <= 2 && kw.kind === 'good') {
        praise.push(kw.label);
        return;
      }
      parts.push(lines[(seed + variant + idx) % lines.length]);
    });
    if (praise.length) {
      parts.splice(1, 0, '그럼에도 ' + praise.join('·') + josa(praise[praise.length - 1], '을', '를') + ' 좋게 봐주셔서 감사하게 생각합니다.');
    }

    var middles = D.middles[state.rating] || D.middles[5];
    parts.push(middles[(seed + variant) % middles.length]);

    if (state.rating <= 2) {
      var mk = D.makeUps[state.industry] || D.makeUps.cafe;
      if (tone === 'sorry') {
        parts.push(mk[(seed + variant) % mk.length]);
      } else {
        parts.push(D.promiseByRating[state.rating] || '확인 후 안내드리겠습니다.');
      }
    }

    var closers = D.closers[tone] || D.closers.polite;
    var closer = fill(closers[(seed + variant + 1) % closers.length], shop);
    var said = parts.join(' ');
    if (said.indexOf(closer.slice(0, 3)) >= 0) {
      for (var k = 0; k < closers.length; k++) {
        var alt = fill(closers[(seed + variant + 1 + k) % closers.length], shop);
        if (said.indexOf(alt.slice(0, 3)) < 0) { closer = alt; break; }
      }
    }
    parts.push(closer);

    return parts.join(' ').replace(/\s{2,}/g, ' ').trim();
  }

  function generate(state) {
    var seed = state.seed || 0;
    var out = [];
    for (var i = 0; i < 3; i++) out.push(build(state, seed, i));
    return out.map(function (t) {
      return { text: t, length: t.length };
    });
  }

  window.BIZ_REVIEW = {
    generate: generate,
    industries: D.industries,
    tones: [
      { id: 'polite', label: '정중', hint: '실수 없이 무난하게' },
      { id: 'witty', label: '유쾌', hint: '단골이 생기는 말투' },
      { id: 'sorry', label: '사과·보상', hint: '1~3점 대응용' }
    ],
    ratings: [5, 4, 3, 2, 1]
  };
})();
