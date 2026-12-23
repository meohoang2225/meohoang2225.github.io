/* =========================================================
   VŨ TRỤ CÁNH BƯỚM
   ---------------------------------------------------------
   Đọc data/universe.json rồi:
   1. Gắn nút 🦋 vào đoạn văn có mối nối cánh bướm.
      Bấm vào mới hiện truyện nối tới, để không lộ trước.
   2. Hiện mục "Truyện liên quan" dưới chương: truyện thuộc
      chuỗi nào, nên đọc trước và sau truyện nào.

   Thêm truyện mới vào vũ trụ: chỉ cần sửa data/universe.json
   (thêm truyện vào "chains", thêm mối nối vào "links").
   Chuỗi rẽ nhánh: ghi "after": "<id truyện gốc>" cho truyện nhánh.
   "match" là một đoạn chữ nguyên văn nằm trong đoạn văn cần
   gắn 🦋; bỏ "match" ở đầu nào thì đầu đó không có 🦋.

   Chuỗi bí mật: ghi "secret": true thì 🦋 và mục "Truyện liên
   quan" của truyện chỉ hiện khi người đọc tới chương cuối
   truyện đó (sau đó mở luôn ở mọi chương để đọc lại).

   Phụ thuộc: reader.js phát sự kiện reader:chapterLoaded.
   ========================================================= */

(function () {

    "use strict";

    const DATA_URL = "data/universe.json";
    const LIST_URL = "data/novels.json";
    const UNLOCK_KEY = "universeUnlocked";

    let dataPromise = null;
    let latestKey = "";


    /* ---------------------------------------------------------
       DATA
    --------------------------------------------------------- */

    function fetchJson(url) {

        return fetch(url, { cache: "default" })
            .then(function (res) {
                if (!res.ok) { throw new Error(url + " " + res.status); }
                return res.json();
            });
    }


    function loadData() {

        if (!dataPromise) {

            dataPromise = Promise.all([
                fetchJson(DATA_URL),
                fetchJson(LIST_URL).catch(function () { return []; })
            ]).then(function (results) {

                const universe = results[0] || {};
                const titles = {};

                (results[1] || []).forEach(function (n) {
                    if (n && n.id) { titles[n.id] = n.title || n.id; }
                });

                universe.chains = universe.chains || [];
                universe.links = universe.links || [];
                universe.titles = titles;

                return universe;
            });
        }

        return dataPromise;
    }


    /* ---------------------------------------------------------
       HELPERS
    --------------------------------------------------------- */

    function escapeHtml(text) {

        return String(text == null ? "" : text)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }


    function squash(text) {

        return String(text || "")
            .replace(/ /g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }


    function titleOf(universe, novelId) {

        return universe.titles[novelId] || novelId;
    }


    /* ---------------------------------------------------------
       CHUỖI BÍ MẬT
    --------------------------------------------------------- */

    function isSecret(universe, novelId) {

        return universe.chains.some(function (c) {
            return c.secret && (c.stories || []).some(function (s) {
                return s.novel === novelId;
            });
        });
    }


    function readUnlocked() {

        try { return JSON.parse(localStorage.getItem(UNLOCK_KEY)) || {}; }
        catch (e) { return {}; }
    }


    function unlock(novelId) {

        const all = readUnlocked();

        all[novelId] = true;

        try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(all)); }
        catch (e) { /* bỏ qua */ }
    }


    function hideRelated() {

        const box = document.getElementById("universeRelated");

        if (box) {
            box.hidden = true;
            box.innerHTML = "";
        }
    }


    function readerUrl(novelId, chapterId) {

        let url = "reader.html?novel=" + encodeURIComponent(novelId);

        if (chapterId) {
            url += "&chapter=" + encodeURIComponent(chapterId);
        }

        return url;
    }


    function chapterLabel(chapterId) {

        const n = parseInt(chapterId, 10);

        return isNaN(n) ? "" : "chương " + n;
    }


    function findParagraph(root, match) {

        if (!match) { return null; }

        const needle = squash(match);
        const paragraphs = root.querySelectorAll("p");

        for (let i = 0; i < paragraphs.length; i++) {

            if (squash(paragraphs[i].textContent).indexOf(needle) !== -1) {
                return paragraphs[i];
            }
        }

        return null;
    }


    /* ---------------------------------------------------------
       1. NÚT 🦋 TRONG CHƯƠNG
    --------------------------------------------------------- */

    /*
     * Gom các mối nối theo đoạn văn: một đoạn có thể vừa gieo hạt
     * cho hai truyện, nên một nút mở ra một thẻ liệt kê đủ.
     */
    function collectMarks(universe, novelId, chapterId) {

        const marks = [];

        universe.links.forEach(function (link) {

            const from = link.from || {};
            const to = link.to || {};

            if (from.novel === novelId && String(from.chapter) === chapterId && from.match) {

                marks.push({
                    match: from.match,
                    kind: "seed",
                    novel: to.novel,
                    chapter: to.chapter,
                    hint: link.seedHint
                });
            }

            if (to.novel === novelId && String(to.chapter) === chapterId && to.match) {

                marks.push({
                    match: to.match,
                    kind: "fruit",
                    novel: from.novel,
                    chapter: from.chapter,
                    hint: link.fruitHint
                });
            }
        });

        return marks;
    }


    function buildCard(universe, entries) {

        const card = document.createElement("div");
        card.className = "bf-card";
        card.hidden = true;
        card.setAttribute("role", "note");

        let html = "";

        entries.forEach(function (e) {

            const title = escapeHtml(titleOf(universe, e.novel));
            const lead = e.kind === "seed"
                ? "Chi tiết nhỏ này còn vang tới một truyện khác"
                : "Chuyện này bắt đầu từ một truyện khác";

            html += '<div class="bf-entry">';
            html += '<span class="bf-lead">🦋 ' + lead + "</span>";

            if (e.hint) {
                html += '<span class="bf-hint">' + escapeHtml(e.hint) + "</span>";
            }

            html += '<span class="bf-story">' + title + "</span>";
            html += '<span class="bf-actions">';

            if (e.kind === "seed") {

                // Đi tới truyện sau: mở từ đầu để không lộ cốt truyện ấy.
                html += '<a class="bf-link" href="' + readerUrl(e.novel) + '">Đọc truyện này từ đầu →</a>';

            } else {

                html += '<a class="bf-link" href="' + readerUrl(e.novel, e.chapter) + '">Tới ' +
                    escapeHtml(chapterLabel(e.chapter)) + " →</a>";
                html += '<a class="bf-link bf-link-soft" href="' + readerUrl(e.novel) + '">Đọc từ đầu</a>';
            }

            html += "</span></div>";
        });

        card.innerHTML = html;

        return card;
    }


    function renderMarks(universe, novelId, chapterId) {

        const root = document.getElementById("chapterContent");

        if (!root) { return; }

        root.querySelectorAll(".bf-mark, .bf-card").forEach(function (el) {
            el.remove();
        });

        const marks = collectMarks(universe, novelId, chapterId);
        const groups = [];

        marks.forEach(function (m) {

            const p = findParagraph(root, m.match);

            if (!p) {
                console.warn("[universe] Không tìm thấy đoạn:", m.match);
                return;
            }

            let group = groups.find(function (g) { return g.p === p; });

            if (!group) {
                group = { p: p, entries: [] };
                groups.push(group);
            }

            group.entries.push(m);
        });

        groups.forEach(function (g) {

            const card = buildCard(universe, g.entries);

            // Nút không có chữ bên trong (emoji vẽ bằng CSS) để
            // chức năng nghe truyện không đọc lên.
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "bf-mark";
            btn.setAttribute("aria-label", "Mối nối cánh bướm");
            btn.setAttribute("aria-expanded", "false");
            btn.title = "Mối nối cánh bướm";

            btn.addEventListener("click", function () {

                const open = card.hidden;

                card.hidden = !open;
                btn.setAttribute("aria-expanded", open ? "true" : "false");
                btn.classList.toggle("is-open", open);
            });

            g.p.appendChild(document.createTextNode(" "));
            g.p.appendChild(btn);
            g.p.insertAdjacentElement("afterend", card);
        });
    }


    /* ---------------------------------------------------------
       2. MỤC "TRUYỆN LIÊN QUAN"
    --------------------------------------------------------- */

    function renderRelated(universe, novelId) {

        const box = document.getElementById("universeRelated");

        if (!box) { return; }

        const chains = universe.chains.filter(function (c) {
            return (c.stories || []).some(function (s) { return s.novel === novelId; });
        });

        // Truyện nối ngoài chuỗi (chỉ hiện tên, không kể nội dung).
        const inChain = {};

        chains.forEach(function (c) {
            c.stories.forEach(function (s) { inChain[s.novel] = true; });
        });

        const extra = [];

        universe.links.forEach(function (l) {

            const a = l.from && l.from.novel;
            const b = l.to && l.to.novel;
            const other = a === novelId ? b : (b === novelId ? a : null);

            if (other && !inChain[other] && extra.indexOf(other) === -1) {
                extra.push(other);
            }
        });

        if (chains.length === 0 && extra.length === 0) {
            box.hidden = true;
            box.innerHTML = "";
            return;
        }

        let html = '<h2 class="ur-title">🦋 Truyện liên quan</h2>';

        html += '<p class="ur-intro">Truyện này thuộc <strong>' +
            escapeHtml(universe.name || "vũ trụ truyện") + "</strong>. " +
            escapeHtml(universe.intro || "") + "</p>";

        chains.forEach(function (c) {

            const idx = c.stories.findIndex(function (s) { return s.novel === novelId; });

            // Truyện đứng trước: "after" nếu chuỗi rẽ nhánh, không thì truyện liền trên.
            const prevOf = function (i) {
                const s = c.stories[i];
                if (s.after) { return s.after; }
                return i > 0 ? c.stories[i - 1].novel : null;
            };

            const prev = prevOf(idx);
            const nexts = c.stories
                .filter(function (s, i) { return i !== idx && prevOf(i) === novelId; })
                .map(function (s) { return s.novel; });

            html += '<div class="ur-chain">';
            html += '<div class="ur-chain-title">' + escapeHtml(c.title) + "</div>";

            if (c.secret) {
                html += '<div class="ur-teaser">Bạn vừa mở khóa chuỗi này. Đọc lại từ <a href="' +
                    readerUrl(novelId) + '">chương 1</a>, các dấu 🦋 đã hiện ra.</div>';
            }

            if (c.teaser) {
                html += '<div class="ur-teaser">' + escapeHtml(c.teaser) + "</div>";
            }

            html += '<ol class="ur-steps">';

            c.stories.forEach(function (s, i) {

                const current = i === idx;
                const label = s.label ? '<span class="ur-label">' + escapeHtml(s.label) + "</span>" : "";
                const name = escapeHtml(titleOf(universe, s.novel));

                html += '<li class="ur-step' + (current ? " is-current" : "") + '">';
                html += current
                    ? '<span class="ur-name">' + name + '</span><span class="ur-here">Bạn đang đọc</span>'
                    : '<a class="ur-name" href="' + readerUrl(s.novel) + '">' + name + "</a>";
                html += label + "</li>";
            });

            html += "</ol>";

            if (prev || nexts.length) {

                html += '<div class="ur-nav">';

                if (prev) {
                    html += '<a class="ur-nav-link" href="' + readerUrl(prev) + '"><small>Nên đọc trước</small>' +
                        escapeHtml(titleOf(universe, prev)) + "</a>";
                }

                nexts.forEach(function (n) {
                    html += '<a class="ur-nav-link ur-nav-next" href="' + readerUrl(n) + '"><small>Đọc tiếp</small>' +
                        escapeHtml(titleOf(universe, n)) + "</a>";
                });

                html += "</div>";
            }

            html += "</div>";
        });

        if (extra.length) {

            html += '<div class="ur-extra"><span>Cũng có sợi chỉ nối tới:</span> ';
            html += extra.map(function (id) {
                return '<a href="' + readerUrl(id) + '">' + escapeHtml(titleOf(universe, id)) + "</a>";
            }).join(", ");
            html += "</div>";
        }

        box.innerHTML = html;
        box.hidden = false;
    }


    /* ---------------------------------------------------------
       HOOK
    --------------------------------------------------------- */

    document.addEventListener("reader:chapterLoaded", function (event) {

        const detail = event.detail || {};
        const novelId = detail.novelId;
        const chapterId = detail.chapter && detail.chapter.id != null
            ? String(detail.chapter.id)
            : (detail.chapters && detail.chapters[detail.index]
                ? String(detail.chapters[detail.index].id)
                : "");

        if (!novelId) { return; }

        const key = novelId + "/" + chapterId;
        latestKey = key;

        const isLast = Array.isArray(detail.chapters) &&
            detail.chapters.length > 0 &&
            detail.index >= detail.chapters.length - 1;

        loadData()
            .then(function (universe) {
                // Người đọc đã chuyển chương khác trong lúc chờ tải.
                if (key !== latestKey) { return; }

                if (isSecret(universe, novelId)) {

                    if (isLast) { unlock(novelId); }

                    if (!isLast && !readUnlocked()[novelId]) {
                        hideRelated();
                        return;
                    }
                }

                renderMarks(universe, novelId, chapterId);
                renderRelated(universe, novelId);
            })
            .catch(function (err) {
                console.warn("[universe]", err);
            });
    });

})();
