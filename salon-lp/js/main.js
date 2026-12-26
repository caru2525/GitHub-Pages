/**
 * salon-lp / 描画スクリプト
 * =====================================================================
 * js/site-config.js の内容をページに流し込む。
 * HTML側の記法は次の2つだけ。
 *   data-field="パス"   … その要素のテキストを設定値で置き換える
 *   data-render="キー"  … その要素の中身をリスト描画する
 * 文章を追加・変更するときは site-config.js だけを編集すればよい。
 * ===================================================================== */
(function () {
  'use strict';

  var CFG = window.SITE_CONFIG || {};

  /* ---------- ユーティリティ ---------- */

  // 'salon.name' のようなパスで設定値を取り出す
  function pick(path) {
    return path.split('.').reduce(function (obj, key) {
      return (obj === null || obj === undefined) ? undefined : obj[key];
    }, CFG);
  }

  // {text, tbd} 形式と素の文字列の両方を受け取れるようにする
  function valueOf(v) {
    if (v === null || v === undefined) return { text: '', tbd: false };
    if (typeof v === 'object') return { text: v.text || '', tbd: !!v.tbd };
    return { text: String(v), tbd: false };
  }

  function setText(el, v) {
    var val = valueOf(v);
    el.textContent = val.text;
    el.classList.toggle('tbd', val.tbd);
    if (val.text === '') el.classList.add('is-empty');
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // {text, tbd} を要素に流し込みつつ未確定マーカーも付ける
  function fill(node, v) {
    setText(node, v);
    return node;
  }

  /* ---------- data-field の一括適用 ---------- */

  function applyFields() {
    var title = valueOf(pick('salon.name')).text + '｜' + valueOf(pick('salon.catchLead')).text;

    document.querySelectorAll('[data-field]').forEach(function (node) {
      var path = node.getAttribute('data-field');
      if (path === 'meta.title') { document.title = title; return; }
      var v = pick(path);
      if (v === undefined) return;   // 設定に無いキーはHTMLの初期表示を残す
      setText(node, v);
    });
  }

  /* ---------- 各セクションの描画 ---------- */

  var renderers = {

    // お悩み共感（チェックリスト）
    worries: function (root) {
      (pick('worries.items') || []).forEach(function (item) {
        var li = el('li', 'worry-item');
        li.appendChild(el('span', 'worry-item__check', '✓'));
        li.appendChild(fill(el('span'), item));
        root.appendChild(li);
      });
    },

    // サービスの3ポイント
    'service.points': function (root) {
      (pick('service.points') || []).forEach(function (p) {
        var box = el('div', 'service-point');
        box.appendChild(el('p', 'service-point__title', p.title));
        box.appendChild(el('p', 'service-point__body', p.body));
        if (p.tbd) box.classList.add('tbd');
        root.appendChild(box);
      });
    },

    // 選ばれる理由
    reasons: function (root) {
      (pick('reasons.items') || []).forEach(function (item, i) {
        var card = el('div', 'reason-card');
        card.appendChild(el('span', 'reason-card__no', 'REASON 0' + (i + 1)));
        card.appendChild(el('h3', 'reason-card__title', item.title));
        card.appendChild(el('p', 'reason-card__body', item.body));
        if (item.tbd) card.classList.add('tbd');
        root.appendChild(card);
      });
    },

    // ご利用の流れ
    flow: function (root) {
      (pick('flow.items') || []).forEach(function (item) {
        var li = el('li', 'flow-item');
        var step = el('span', 'flow-item__step');
        if (item.icon) {
          var icon = el('img', 'flow-item__icon');
          icon.src = item.icon;
          icon.alt = '';
          icon.loading = 'lazy';
          step.appendChild(icon);
        }
        step.appendChild(el('span', 'flow-item__no', item.step));
        li.appendChild(step);
        var body = el('div');
        body.appendChild(el('h3', 'flow-item__title', item.title));
        body.appendChild(el('p', 'flow-item__body', item.body));
        if (item.tbd) body.classList.add('tbd');
        li.appendChild(body);
        root.appendChild(li);
      });
    },

    // 料金プラン
    pricing: function (root) {
      (pick('pricing.items') || []).forEach(function (item) {
        var card = el('div', 'price-card' + (item.featured ? ' price-card--featured' : ''));
        if (item.badge || item.featured) {
          card.appendChild(el('span', 'price-card__badge', item.badge || 'おすすめ'));
        }
        card.appendChild(el('h3', 'price-card__name', item.name));
        var price = el('p', 'price-card__price');
        price.appendChild(el('strong', null, item.price));
        price.appendChild(el('span', null, item.unit));
        card.appendChild(price);
        card.appendChild(el('p', 'price-card__body', item.body));
        if (item.tbd) card.classList.add('tbd');
        root.appendChild(card);
      });
    },

    // お客様の声（素材が無い間は「準備中」表示）
    voices: function (root) {
      var items = pick('voices.items') || [];
      if (!items.length) {
        var box = el('div', 'empty-box');
        box.appendChild(el('span', 'empty-box__label', '準備中'));
        box.appendChild(fill(el('p', 'empty-box__text'), pick('voices.emptyText')));
        root.appendChild(box);
        return;
      }
      var grid = el('div', 'voice-grid');
      items.forEach(function (item) {
        var card = el('div', 'voice-card');
        card.appendChild(el('p', 'voice-card__body', item.body));
        card.appendChild(el('p', 'voice-card__meta', item.meta));
        if (item.tbd) card.classList.add('tbd');
        grid.appendChild(card);
      });
      root.appendChild(grid);
    },

    // 店内フォトギャラリー
    gallery: function (root) {
      (pick('gallery.items') || []).forEach(function (item) {
        var fig = el('figure', 'gallery-item');
        var img = el('img');
        img.src = item.src;
        img.alt = item.alt || '';
        img.loading = 'lazy';
        fig.appendChild(img);
        root.appendChild(fig);
      });
    },

    // よくある質問（アコーディオン）
    faq: function (root) {
      (pick('faq.items') || []).forEach(function (item) {
        var details = el('details', 'faq-item');
        var summary = el('summary');
        summary.appendChild(el('span', 'faq-item__q', 'Q'));
        summary.appendChild(el('span', null, item.q));
        details.appendChild(summary);
        details.appendChild(el('div', 'faq-item__a', item.a));
        if (item.tbd) details.classList.add('tbd');
        root.appendChild(details);
      });
    },

    // グラフ（横棒）。data は [{ label, value, note }]
    charts: function (root) {
      (pick('charts.items') || []).forEach(function (chart) {
        var data = chart.data || [];
        if (!data.length) return;
        var max = data.reduce(function (m, d) { return Math.max(m, Number(d.value) || 0); }, 0) || 1;

        var fig = el('figure', 'chart' + (chart.placeholder ? ' chart--placeholder' : ''));

        var head = el('figcaption', 'chart__head');
        head.appendChild(el('h3', 'chart__title', chart.title));
        if (chart.placeholder) head.appendChild(el('span', 'chart__badge', '仮データ'));
        fig.appendChild(head);

        var bars = el('div', 'chart__bars');
        data.forEach(function (d) {
          var value = Number(d.value) || 0;
          var text = d.note || (value + (chart.unit || ''));

          var row = el('div', 'chart__row');
          row.tabIndex = 0;
          row.dataset.tip = d.label + '：' + text;
          row.appendChild(el('span', 'chart__label', d.label));

          var track = el('div', 'chart__track');
          var bar = el('div', 'chart__bar');
          bar.style.width = Math.max(4, Math.round((value / max) * 100)) + '%';
          track.appendChild(bar);
          row.appendChild(track);

          row.appendChild(el('span', 'chart__value', text));
          bars.appendChild(row);
        });
        bars.setAttribute('aria-hidden', 'true');
        fig.appendChild(bars);

        // 数値は表としても提供する（スクリーンリーダー用）
        var table = el('table', 'sr-only');
        var caption = el('caption', null, chart.title);
        table.appendChild(caption);
        var thead = el('thead');
        var htr = el('tr');
        htr.appendChild(el('th', null, '項目'));
        htr.appendChild(el('th', null, '値'));
        thead.appendChild(htr);
        table.appendChild(thead);
        var tbody = el('tbody');
        data.forEach(function (d) {
          var tr = el('tr');
          tr.appendChild(el('th', null, d.label));
          tr.appendChild(el('td', null, d.note || (d.value + (chart.unit || ''))));
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        fig.appendChild(table);

        if (chart.caption) fig.appendChild(el('p', 'chart__caption', chart.caption));
        if (chart.placeholder) fig.classList.add('tbd');
        root.appendChild(fig);
      });
    },

    // 地図：埋め込みURLがあれば地図、無ければGoogleマップを開くリンク
    // お得な情報／キャンペーン一覧（campaign.html）
    campaign: function (root) {
      var items = pick('campaign.items') || [];
      items.forEach(function (item) {
        var card = el('div', 'campaign-card');
        if (item.badge) card.appendChild(el('span', 'campaign-card__badge', item.badge));
        card.appendChild(el('h2', 'campaign-card__title', item.title));
        card.appendChild(el('p', 'campaign-card__body', item.body));
        if (item.period) card.appendChild(el('p', 'campaign-card__period', item.period));
        if (item.tbd) card.classList.add('tbd');
        root.appendChild(card);
      });

      var empty = el('div', 'campaign-empty');
      empty.appendChild(fill(el('p', 'campaign-empty__text'), pick('campaign.emptyText')));
      root.appendChild(empty);
    },

    map: function (root) {
      var embed = valueOf(pick('salon.mapUrl')).text;
      if (embed) {
        root.textContent = '';
        root.classList.add('access-map--embed');
        var frame = document.createElement('iframe');
        frame.src = embed;
        frame.loading = 'lazy';
        frame.title = '地図';
        frame.referrerPolicy = 'no-referrer-when-downgrade';
        frame.allowFullscreen = true;
        root.appendChild(frame);
        return;
      }

      var link = valueOf(pick('salon.mapLinkUrl')).text;
      if (!link) return;                      // どちらも無ければプレースホルダーのまま
      root.textContent = '';
      root.appendChild(fill(el('p', 'access-map__address'), pick('salon.address')));
      var a = el('a', 'access-map__link', 'Googleマップで開く');
      a.href = link;
      a.target = '_blank';
      a.rel = 'noopener';
      root.appendChild(a);

      // 近隣コインパーキング
      var lots = pick('salon.nearbyParking') || [];
      if (lots.length) {
        var box = el('div', 'access-map__parking');
        box.appendChild(el('p', 'access-map__parking-title', '満車の場合の近隣コインパーキング'));
        var list = el('ul', 'access-map__parking-list');
        lots.forEach(function (lot) {
          var li = el('li');
          var link2 = el('a', null, lot.name);
          link2.href = lot.url;
          link2.target = '_blank';
          link2.rel = 'noopener';
          if (lot.tbd) li.classList.add('tbd');
          li.appendChild(link2);
          list.appendChild(li);
        });
        box.appendChild(list);
        root.appendChild(box);
      }
    }
  };

  function renderSections() {
    document.querySelectorAll('[data-render]').forEach(function (root) {
      var key = root.getAttribute('data-render');
      var fn = renderers[key];
      if (!fn) return;
      if (key !== 'map') root.textContent = '';
      fn(root);
    });
  }

  /* ---------- 画像の差し込み（data-image） ---------- */

  function applyImages() {
    document.querySelectorAll('[data-image]').forEach(function (img) {
      var v = pick(img.getAttribute('data-image'));
      if (!v || !v.src) return;
      img.src = v.src;
      if (v.alt) img.alt = v.alt;
      var figure = img.closest('figure') || img;
      figure.classList.toggle('tbd', !!v.tbd);
    });
  }

  /* ---------- グラフのツールチップ ---------- */

  function setupChartTips() {
    var rows = document.querySelectorAll('.chart__row[data-tip]');
    if (!rows.length) return;

    var tip = el('div', 'chart-tip');
    tip.setAttribute('role', 'status');
    document.body.appendChild(tip);

    function show(e) {
      var row = e.currentTarget;
      var box = row.getBoundingClientRect();
      tip.textContent = row.dataset.tip;
      tip.classList.add('is-visible');
      tip.style.left = Math.round(box.left + box.width / 2) + 'px';
      tip.style.top = Math.round(box.top + window.scrollY - 10) + 'px';
    }
    function hide() { tip.classList.remove('is-visible'); }

    rows.forEach(function (row) {
      row.addEventListener('mouseenter', show);
      row.addEventListener('focus', show);
      row.addEventListener('mouseleave', hide);
      row.addEventListener('blur', hide);
    });
    window.addEventListener('scroll', hide, { passive: true });
  }

  /* ---------- LINEリンクの差し込み ---------- */

  function applyLineLinks() {
    var url = valueOf(pick('cta.lineUrl')).text;
    document.querySelectorAll('[data-line-link]').forEach(function (a) {
      if (url && url !== '#') {
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        a.classList.remove('tbd');
      } else {
        // URL未発行のデモ版はHTMLに書かれた誘導先（最終CTAセクション）のまま
        a.classList.add('tbd');
      }
    });
  }

  /* ---------- SEO：メタタグと構造化データ ---------- */

  function absoluteUrl(path) {
    var base = valueOf(pick('seo.siteUrl')).text;
    if (!path) return '';
    if (/^https?:/.test(path)) return path;
    if (!base) return path;
    return base.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '');
  }

  function setMeta(selector, attr, value) {
    if (!value) return;
    var node = document.querySelector(selector);
    if (node) node.setAttribute(attr, value);
  }

  function applySeo() {
    var site = valueOf(pick('seo.siteUrl')).text;
    var desc = valueOf(pick('seo.description')).text;
    var ogImage = absoluteUrl(valueOf(pick('seo.ogImage')).text);
    var title = document.title;

    setMeta('meta[name="description"]', 'content', desc);
    setMeta('meta[property="og:description"]', 'content', desc);
    setMeta('meta[property="og:title"]', 'content', title);
    setMeta('meta[property="og:site_name"]', 'content', valueOf(pick('salon.name')).text);
    setMeta('meta[property="og:image"]', 'content', ogImage);
    setMeta('meta[name="twitter:image"]', 'content', ogImage);
    if (site) {
      setMeta('link[rel="canonical"]', 'href', site);
      setMeta('meta[property="og:url"]', 'content', site);
    }

    // --- 店舗情報（LocalBusiness）：確定済みの情報のみ出力する ---
    var business = {
      '@context': 'https://schema.org',
      '@type': 'HealthAndBeautyBusiness',
      name: valueOf(pick('salon.name')).text,
      description: desc,
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'JP',
        addressRegion: pick('seo.addressRegion'),
        addressLocality: pick('seo.addressLocality'),
        streetAddress: pick('seo.streetAddress'),
        postalCode: valueOf(pick('salon.postalCode')).text.replace('〒', '')
      },
      areaServed: pick('seo.areaServed'),
      priceRange: pick('seo.priceRange'),
      paymentAccepted: '現金',
      currenciesAccepted: 'JPY'
    };
    if (site) { business.url = site; }
    if (ogImage) { business.image = ogImage; }
    var tel = valueOf(pick('seo.telephone')).text;
    if (tel) { business.telephone = tel; }
    var sameAs = pick('seo.sameAs') || [];
    if (sameAs.length) { business.sameAs = sameAs; }
    var openingHours = pick('seo.openingHours') || [];
    if (openingHours.length) {
      business.openingHoursSpecification = openingHours.map(function (spec) {
        return {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: spec.days,
          opens: spec.opens,
          closes: spec.closes
        };
      });
    }

    // --- よくある質問（FAQPage）：確定済みの回答のみ ---
    var faqItems = (pick('faq.items') || []).filter(function (item) { return !item.tbd; });
    var graph = [business];
    if (faqItems.length) {
      graph.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map(function (item) {
          return {
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: { '@type': 'Answer', text: item.a }
          };
        })
      });
    }

    var script = document.createElement('script');
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(graph.length === 1 ? graph[0] : graph);
    document.head.appendChild(script);
  }

  /* ---------- GA4（IDが設定されていれば読み込む） ---------- */

  function applyAnalytics() {
    var id = (pick('analytics.ga4Id') || '').trim();
    if (!id) return;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    window.gtag = gtag;
    gtag('js', new Date());
    gtag('config', id);
  }

  /* ---------- 未確定項目ハイライト（デモ用トグル） ---------- */

  function setupTbdToggle() {
    var demo = CFG.demo || {};
    if (demo.showTbdMarker) document.body.classList.add('show-tbd');
    if (!demo.showTbdToggle) return;

    var btn = el('button', 'demo-toggle');
    btn.type = 'button';
    btn.appendChild(el('span', 'demo-toggle__dot'));
    btn.appendChild(el('span', null, '未確定項目を表示'));
    btn.setAttribute('aria-pressed', String(!!demo.showTbdMarker));
    btn.addEventListener('click', function () {
      var on = document.body.classList.toggle('show-tbd');
      btn.setAttribute('aria-pressed', String(on));
    });
    document.body.appendChild(btn);
  }

  /* ---------- スクロール表示アニメーション ---------- */

  function setupReveal() {
    var targets = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      targets.forEach(function (t) { t.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: .08 });
    targets.forEach(function (t) { io.observe(t); });
  }

  /* ---------- 起動 ---------- */

  /* ---------- お知らせバー ---------- */

  function setupNotice() {
    var bar = document.querySelector('.notice');
    if (!bar) return;
    var text = valueOf(pick('notice.text'));
    if (!text.text) { bar.remove(); document.body.classList.add('no-notice'); return; }

    var label = valueOf(pick('notice.linkLabel')).text;
    var href = pick('notice.linkHref');
    var inner = bar.querySelector('.notice__inner');
    inner.textContent = '';
    inner.appendChild(el('span', 'notice__text', text.text));
    if (label && href) {
      var a = el('a', 'notice__link', label);
      a.href = href;
      inner.appendChild(a);
    }
    bar.classList.toggle('tbd', text.tbd);
  }

  function init() {
    setupNotice();
    renderSections();
    applyFields();
    applyImages();
    setupChartTips();
    applyLineLinks();
    applySeo();
    applyAnalytics();
    setupTbdToggle();
    setupReveal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
