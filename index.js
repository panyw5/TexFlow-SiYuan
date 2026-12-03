"use strict";

const {Plugin, Setting, showMessage} = require("siyuan");

const DEFAULTS = {quotes: false};
const WORD = /[a-zA-Z]/;
const PAIRS = new Map([["{", "}"], ["[", "]"], ["(", ")"]]);
// «...» 标记空的参数停靠点，标记内的示例值只用于候选说明。
const raw = String.raw;
const twoRows = "  {«a»}\\\\\n  {«b»}";
const COMMANDS = [
    ["frac", "分式", "Fraction", raw`frac{«»}{«»}`, raw`\frac{1}{2}`],
    ["dfrac", "显示样式分式", "Display-style fraction", raw`dfrac{«»}{«»}`, raw`\dfrac{1}{2}`],
    ["tfrac", "文本样式分式", "Text-style fraction", raw`tfrac{«»}{«»}`, raw`\tfrac{1}{2}`],
    ["sqrt", "平方根", "Square root", "sqrt{«»}", raw`\sqrt{x}`],
    ["sum", "求和", "Summation", "sum_{«i=1»}^{«n»} «x_i»"],
    ["int", "定积分", "Definite integral", raw`int_{«0»}^{«1»} «f(x)»\,d«x»`],
    ["prod", "连乘", "Product", "prod_{«i=1»}^{«n»} «a_i»"],
    ["lim", "极限", "Limit", raw`lim_{«x \to 0»}`],
    ["sup", "上确界", "Supremum", raw`sup_{«x \in S»}`],
    ["inf", "下确界", "Infimum", raw`inf_{«x \in S»}`],
    ["max", "最大值", "Maximum", raw`max_{«x \in S»}`],
    ["min", "最小值", "Minimum", raw`min_{«x \in S»}`],
    ["det", "行列式", "Determinant", "det(«A»)"], ["dim", "维数", "Dimension", "dim(«V»)"],
    ["sin", "正弦", "Sine", "sin(«x»)"], ["cos", "余弦", "Cosine", "cos(«x»)"],
    ["tan", "正切", "Tangent", "tan(«x»)"], ["log", "对数", "Logarithm", "log(«x»)"],
    ["ln", "自然对数", "Natural logarithm", "ln(«x»)"], ["exp", "指数函数", "Exponential", "exp(«x»)"],
    ["partial", "偏导数 ∂", "Partial derivative ∂", "partial «f»"],
    ["nabla", "向量微分算子 ∇", "Nabla ∇", "nabla «f»"],
    ["begin", "环境起始", "Start an environment", "begin{«»}"],
    ["end", "环境结束", "End an environment", "end{«»}"],
    ...[["equation", "单条公式", "Equation", "  {«E = mc^2»}"],
        ["align", "多行等式对齐", "Aligned equations"],
        ["aligned", "可嵌入的对齐公式", "Embedded alignment"],
        ["matrix", "无括号矩阵", "Matrix"], ["pmatrix", "圆括号矩阵", "Parenthesized matrix"],
        ["bmatrix", "方括号矩阵", "Square-bracketed matrix"], ["vmatrix", "单竖线矩阵", "Single-bar matrix"],
        ["Vmatrix", "双竖线矩阵", "Double-bar matrix"],
        ["cases", "分段函数", "Piecewise function"]]
        .map(([env, zh, en, body = twoRows]) =>
            [`begin{${env}}`, zh, en, `begin{${env}}\n${body}\n\\end{${env}}`]),
    ...[["text", "公式中的文字", "Text in math mode", "text"], ["textbf", "粗体文字", "Bold text", "text"],
        ["textit", "斜体文字", "Italic text", "text"], ["mathbb", "黑板粗体", "Blackboard bold", "R"],
        ["mathbf", "数学粗体", "Bold math", "x"], ["mathscr", "手写体", "Script", "L"],
        ["mathcal", "花体", "Calligraphic", "A"], ["mathrm", "罗马正体", "Upright Roman", "d"],
        ["mathit", "数学斜体", "Math italic", "x"], ["mathfrak", "哥特体", "Fraktur", "g"],
        ["mathsf", "无衬线体", "Sans serif", "X"], ["mathtt", "等宽体", "Typewriter", "X"],
        ["operatorname", "自定义运算符名称", "Named operator", "rank"], ["overline", "上横线", "Overline", "AB"],
        ["underline", "下横线", "Underline", "x"], ["vec", "向量箭头", "Vector arrow", "v"],
        ["hat", "帽形重音", "Hat accent", "x"], ["bar", "短横线", "Bar accent", "x"], ["boxed", "方框", "Box", "x"]]
        .map(([name, zh, en, arg]) => [name, zh, en, `${name}{«${arg}»}`]),
    ["left(", "自动伸缩圆括号", "Scalable parentheses", raw`left(«»\right)`, raw`\left(x\right)`],
    ["left[", "自动伸缩方括号", "Scalable brackets", raw`left[«»\right]`, raw`\left[x\right]`],
    ["left{", "自动伸缩花括号", "Scalable braces", raw`left\{«»\right\}`, raw`\left\{x\right\}`],
    ["right", "自动伸缩右定界符", "Scalable right delimiter", "right)"],
    ...Object.entries({cdot: "·", times: "×", div: "÷", pm: "±", mp: "∓", cup: "∪", cap: "∩", infty: "∞",
        emptyset: "∅", in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", equiv: "≡", approx: "≈", sim: "∼",
        neq: "≠", leq: "≤", geq: "≥", to: "→", rightarrow: "→", leftarrow: "←", leftrightarrow: "↔",
        Rightarrow: "⇒", Leftrightarrow: "⇔", mapsto: "↦", gets: "←", iff: "⟺", implies: "⟹", forall: "∀",
        exists: "∃", ldots: "…", cdots: "⋯", dots: "…", vert: "|", mid: "∣", iint: "∬", oint: "∮"})
        .map(([name, symbol]) => [name, `数学符号 ${symbol}`, `Math symbol ${symbol}`]),
    ...Object.entries({alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε", zeta: "ζ",
        eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ",
        pi: "π", rho: "ρ", sigma: "σ", tau: "τ", phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
        Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω"})
        .map(([name, symbol]) => [name, `希腊字母 ${symbol}`, `Greek letter ${symbol}`]),
].map(([name, zh, en, template = name, example]) => ({name, zh, en, template: "\\" + template,
    example: example || "\\" + template.replace(/[«»]/g, "")}));

function escapedAt(text, at) {
    let previous = at;
    while (previous > 0 && text[previous - 1] === "\\") previous--;
    return (at - previous) % 2 === 1;
}

function inComment(text, at) {
    for (let i = text.lastIndexOf("\n", at - 1) + 1; i < at; i++) {
        if (text[i] === "%" && !escapedAt(text, i)) return true;
    }
    return false;
}

function tokenize(text) {
    const pattern = /\\(?:[a-zA-Z]+|[^\r\n])|%[^\r\n]*|[{}()[\]]|[\^_]/g;
    const tokens = [];
    let end = 0;
    for (const match of text.matchAll(pattern)) {
        if (match.index > end) tokens.push(["", text.slice(end, match.index)]);
        const token = match[0];
        const kind = token[0] === "\\" ? "command" : token[0] === "%" ? "comment" :
            token === "_" || token === "^" ? "script" : "delimiter";
        tokens.push([kind, token]);
        end = match.index + token.length;
    }
    if (end < text.length) tokens.push(["", text.slice(end)]);
    return tokens;
}

function completionAt(text, start, end, inline = false) {
    if (start !== end || inComment(text, start)) return null;
    const match = /\\(begin\{[a-zA-Z]*|left[([{]|[a-zA-Z]*)$/.exec(text.slice(0, start));
    if (!match || match.index + match[0].length !== start || escapedAt(text, match.index)) return null;
    const prefix = match[1];
    let stop = end;
    const environment = prefix.startsWith("begin{");
    if (!/^left[([{]$/.test(prefix)) while (stop < text.length && WORD.test(text[stop])) stop++;
    if (environment && text[stop] === "}") stop++;
    const matches = COMMANDS.filter(({name}) => name.startsWith(prefix) &&
        !(inline && (name === "begin{align}" || name === "begin{equation}")));
    // 输入完整的 \begin 时优先展示环境模板。
    const exact = matches.findIndex(command => command.name === prefix);
    if (exact > 0) matches.unshift(matches.splice(exact, 1)[0]);
    if (prefix === "begin") matches.push(matches.shift());
    const limit = prefix.startsWith("beg") ? 12 : 8;
    return matches.length ? {start: match.index, end: stop, matches: matches.slice(0, limit)} : null;
}

function completionEdit(text, completion, command) {
    let {template} = command;
    let end = completion.end;
    const suffix = text.slice(end);
    const environment = /^begin\{([a-zA-Z]+)\}$/.exec(command.name);
    if (environment) {
        const existing = /^\{([a-zA-Z]*)\}/.exec(suffix);
        if (existing) end += existing[0].length;
        const previous = existing?.[1] || /^\\begin\{([a-zA-Z]+)\}$/.exec(text.slice(completion.start, end))?.[1];
        // 已有环境时维持 begin/end 一致，也不重复插入环境内容。
        if (previous && text.slice(end).includes(`\\end{${previous}}`)) return null;
    } else if (/^[{[(^_]/.test(suffix) && /^[a-zA-Z]+$/.test(command.name)) {
        template = "\\" + command.name;
    } else if (/^left[([]$/.test(command.name) && /^\\left[([]$/.test(text.slice(completion.start, end))) {
        const close = text[end - 1] === "(" ? ")" : "]";
        if (suffix.startsWith(close)) end++;
        else if (suffix.startsWith(`\\right${close}`)) return null;
    } else if (/^left[([{]$/.test(command.name) && /^[{[(]/.test(suffix)) {
        return null;
    }
    const stops = [];
    let inserted = "";
    let offset = 0;
    for (const match of template.matchAll(/«([^»]*)»/g)) {
        inserted += template.slice(offset, match.index);
        const start = completion.start + inserted.length;
        stops.push({start, end: start});
        offset = match.index + match[0].length;
    }
    inserted += template.slice(offset);
    const exit = completion.start + inserted.length;
    return {start: completion.start, end, text: inserted, caret: stops[0]?.start ?? exit,
        selectionEnd: stops[0]?.end ?? exit, stops, exit};
}

function updateStops(session, value) {
    if (session.value === value) return true;
    const active = session.stops[session.index];
    // 模板外的改动直接结束参数导航，避免旧位置指向无关文本。
    const before = session.value.slice(0, active.start);
    const after = session.value.slice(active.end);
    if (value.length < before.length + after.length || !value.startsWith(before) || !value.endsWith(after)) return false;
    const delta = value.length - session.value.length;
    active.end += delta;
    for (const stop of session.stops.slice(session.index + 1)) {
        stop.start += delta;
        stop.end += delta;
    }
    session.exit += delta;
    session.value = value;
    return true;
}

function pairEdit(text, start, end, key, quotes) {
    if (escapedAt(text, start) || inComment(text, start)) return null;
    const quote = quotes && (key === '"' || key === "'");
    if (start === end && text[start] === key && (quote || "}])".includes(key))) return {caret: start + 1};
    // 单引号紧跟变量时表示导数；连续输入 f'' 也应走原生输入。
    if (quote && key === "'" && start === end && /[\p{L}\p{N}'})\]]/u.test(text[start - 1] || "")) return null;
    const close = quote ? key : PAIRS.get(key);
    return close ? {start, end, text: key + text.slice(start, end) + close,
        caret: start + 1, selectionEnd: end + 1} : null;
}

function deletePair(text, start, end, quotes) {
    if (!start || start !== end || escapedAt(text, start - 1) || inComment(text, start)) return null;
    const open = text[start - 1];
    return (PAIRS.get(open) || (quotes && (open === '"' || open === "'") ? open : undefined)) === text[start] &&
        text[start] !== undefined ? {start: start - 1, end: start + 1, text: "", caret: start - 1} : null;
}

function applyEdit(field, edit) {
    if (edit.text !== undefined) {
        field.setSelectionRange(edit.start, edit.end);
        // Chromium 的原生插入会进入文本域撤销栈，并发出思源实时预览所用的 input 事件。
        let applied = false;
        try {
            applied = edit.text ? field.ownerDocument.execCommand("insertText", false, edit.text) :
                field.ownerDocument.execCommand("delete");
        } catch {}
        if (!applied) {
            field.setRangeText(edit.text, edit.start, edit.end, "end");
            field.dispatchEvent(new field.ownerDocument.defaultView.Event("input", {bubbles: true}));
        }
    }
    field.setSelectionRange(edit.caret, edit.selectionEnd ?? edit.caret);
}

function resolveFormulaField(detail) {
    const panel = detail?.toolbar?.subElement;
    const type = detail?.renderElement?.getAttribute("data-type")?.split(/\s+/) || [];
    if ((!type.includes("NodeMathBlock") && !type.includes("inline-math")) ||
        detail.protyle?.disabled || !panel?.isConnected || panel.classList.contains("fn__none")) return null;
    const field = panel.querySelector(".protyle-util__scroll textarea.b3-text-field");
    return field?.tagName === "TEXTAREA" && !field.readOnly && !field.disabled ?
        {panel, field, inline: type.includes("inline-math")} : null;
}

const TEXT_METRICS = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontVariantLigatures",
    "fontKerning", "fontFeatureSettings", "fontVariationSettings", "letterSpacing", "lineHeight", "wordSpacing",
    "tabSize", "textAlign", "textIndent", "textTransform", "direction", "whiteSpace", "wordBreak", "overflowWrap",
    "paddingTop", "paddingRight", "paddingBottom", "paddingLeft"];
let menuSequence = 0;

function attachEditor(panel, field, inline, readSettings, onDispose) {
    const doc = field.ownerDocument;
    const view = doc.defaultView;
    const parent = field.parentElement;
    const language = /^zh(?:[-_]|$)/i.test(doc.documentElement.lang || view.siyuan?.config?.lang || "") ? "zh" : "en";
    const abort = new view.AbortController();
    const listen = (element, event, handler, opts) => element.addEventListener(event, handler, {...opts, signal: abort.signal});
    const overlay = doc.createElement("div");
    overlay.className = "math-input-assist__overlay";
    overlay.setAttribute("aria-hidden", "true");
    const source = doc.createElement("div");
    overlay.append(source);
    const menu = doc.createElement("div");
    menu.className = "math-input-assist__menu b3-menu";
    menu.id = `math-input-assist-menu-${++menuSequence}`;
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", "LaTeX");
    menu.hidden = true;
    const aria = new Map(["aria-autocomplete", "aria-controls", "aria-activedescendant"].map(name => [name, field.getAttribute(name)]));
    const restore = name => aria.get(name) === null ? field.removeAttribute(name) : field.setAttribute(name, aria.get(name));
    field.setAttribute("aria-autocomplete", "list");
    field.setAttribute("aria-controls", menu.id);
    parent.classList.add("math-input-assist__host");
    parent.append(overlay);
    doc.body.append(menu);

    let composing = false;
    let editing = false;
    let disposed = false;
    let rendered;
    let completion;
    let snippet;
    let selected = 0;
    let frame = 0;

    function closeMenu() {
        completion = undefined;
        menu.hidden = true;
        restore("aria-activedescendant");
    }

    function paint() {
        const rect = field.getBoundingClientRect();
        const style = view.getComputedStyle(field);
        const valid = !composing && rect.width > 0 && rect.height > 0;
        overlay.hidden = !valid;
        field.classList.toggle("math-input-assist__transparent", valid);
        if (!valid) return;
        const base = parent.getBoundingClientRect();
        Object.assign(overlay.style, {
            left: `${rect.left - base.left - parent.clientLeft + parent.scrollLeft + field.clientLeft}px`,
            top: `${rect.top - base.top - parent.clientTop + parent.scrollTop + field.clientTop}px`,
            width: `${field.clientWidth}px`, height: `${field.clientHeight}px`, color: style.color,
        });
        for (const property of TEXT_METRICS) source.style[property] = style[property];
        source.style.width = `${field.clientWidth}px`;
        source.style.transform = `translate(${-field.scrollLeft}px, ${-field.scrollTop}px)`;
        if (rendered === field.value) return;
        rendered = field.value;
        source.replaceChildren(...tokenize(rendered).map(([kind, text]) => {
            if (!kind) return doc.createTextNode(text);
            const span = doc.createElement("span");
            span.className = `math-input-assist__${kind}`;
            span.textContent = text;
            return span;
        }), doc.createTextNode(rendered.endsWith("\n") ? "\u200b" : ""));
    }

    function positionMenu() {
        if (menu.hidden) return;
        const rect = field.getBoundingClientRect();
        const bounds = field.closest(".protyle-util__scroll")?.getBoundingClientRect() || rect;
        const bottom = Math.min(bounds.bottom, rect.bottom);
        const top = Math.max(bounds.top, rect.top);
        if (bottom <= top || bottom < 0 || top > view.innerHeight) return closeMenu();
        menu.style.maxHeight = `${Math.max(36, Math.min(320, Math.max(view.innerHeight - bottom, top) - 8))}px`;
        menu.style.zIndex = String((Number(view.getComputedStyle(panel).zIndex) || 1) + 1);
        menu.style.left = `${Math.max(4, Math.min(rect.left, view.innerWidth - menu.offsetWidth - 4))}px`;
        menu.style.top = `${Math.max(4, view.innerHeight - bottom >= menu.offsetHeight + 4 || bottom < top + 4
            ? bottom + 4 : top - menu.offsetHeight - 4)}px`;
    }

    function schedulePaint() {
        if (frame) return;
        frame = view.requestAnimationFrame(() => {
            frame = 0;
            if (disposed) return;
            paint();
            positionMenu();
        });
    }

    function select(index) {
        selected = index;
        Array.from(menu.children).forEach((child, i) => child.setAttribute("aria-selected", String(i === index)));
        const option = menu.children[index];
        field.setAttribute("aria-activedescendant", option.id);
        if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
        else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) {
            menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
        }
    }

    function suggest() {
        const next = !composing && doc.activeElement === field && completionAt(field.value, field.selectionStart, field.selectionEnd, inline);
        if (!next) return closeMenu();
        completion = next;
        menu.replaceChildren(...next.matches.map((command, index) => {
            const option = doc.createElement("div");
            option.id = `${menu.id}-${index}`;
            option.className = "b3-menu__item math-input-assist__option";
            option.setAttribute("role", "option");
            option.dataset.index = String(index);
            const name = doc.createElement("code");
            name.textContent = "\\" + command.name;
            const description = doc.createElement("span");
            description.textContent = command[language];
            const example = doc.createElement("code");
            example.className = "math-input-assist__example ft__on-surface";
            example.textContent = command.example.replace(/\s+/g, " ");
            example.title = command.example;
            option.append(name, description, example);
            return option;
        }));
        menu.hidden = false;
        menu.scrollTop = 0;
        positionMenu();
        if (!menu.hidden) select(0);
    }

    function edit(change) {
        editing = true;
        try { applyEdit(field, change); } finally { editing = false; }
        if (snippet && !updateStops(snippet, field.value)) snippet = undefined;
        schedulePaint();
    }

    function accept(index) {
        const next = completionAt(field.value, field.selectionStart, field.selectionEnd, inline);
        const command = completion?.matches[index];
        closeMenu();
        if (!command || !next?.matches.includes(command)) return;
        const change = completionEdit(field.value, next, command);
        if (!change) return;
        const expected = field.value.slice(0, change.start) + change.text + field.value.slice(change.end);
        edit(change);
        if (change.stops.length && field.value === expected) {
            snippet = {stops: change.stops, exit: change.exit, index: 0, value: field.value};
        }
    }

    function moveStop(backward) {
        if (!snippet) return false;
        if (!updateStops(snippet, field.value)) {
            snippet = undefined;
            return false;
        }
        const active = snippet.stops[snippet.index];
        if (field.selectionStart < active.start || field.selectionEnd > active.end) {
            snippet = undefined;
            return false;
        }
        const index = Math.max(0, snippet.index + (backward ? -1 : 1));
        closeMenu();
        if (index === snippet.stops.length) {
            field.setSelectionRange(snippet.exit, snippet.exit);
            snippet = undefined;
        } else {
            const stop = snippet.stops[index];
            snippet.index = index;
            field.setSelectionRange(stop.start, stop.end);
        }
        return true;
    }

    function consume(event) {
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    listen(field, "keydown", event => {
        if (composing || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
        const {key} = event;
        if (completion && !event.shiftKey) {
            if (key === "ArrowDown" || key === "ArrowUp") {
                consume(event);
                const count = completion.matches.length;
                select((selected + (key === "ArrowDown" ? 1 : count - 1)) % count);
                return;
            }
            if (key === "Tab" || key === "Enter" || key === "Escape") {
                consume(event);
                if (key === "Escape") closeMenu(); else accept(selected);
                return;
            }
        }
        if (key === "Tab") {
            consume(event);
            if (!moveStop(event.shiftKey)) {
                closeMenu();
                const {selectionStart: start, selectionEnd: end} = field;
                edit({start, end, text: "    ", caret: start + 4});
            }
            return;
        }
        if (key === "Escape" && snippet) {
            snippet = undefined;
            consume(event);
            return;
        }
        if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(key)) closeMenu();
        if (key === "Backspace" && !event.shiftKey) {
            const change = deletePair(field.value, field.selectionStart, field.selectionEnd, readSettings().quotes);
            if (change) { consume(event); closeMenu(); edit(change); }
        }
    }, {capture: true});
    listen(field, "beforeinput", event => {
        if (editing || composing || event.isComposing || !event.cancelable || event.inputType !== "insertText" ||
            typeof event.data !== "string" || event.data.length !== 1) return;
        const change = pairEdit(field.value, field.selectionStart, field.selectionEnd, event.data, readSettings().quotes);
        if (change) { consume(event); edit(change); suggest(); }
    }, {capture: true});
    listen(field, "input", event => {
        schedulePaint();
        if (snippet && !editing && (event.inputType === "historyUndo" || event.inputType === "historyRedo" ||
            !updateStops(snippet, field.value))) snippet = undefined;
        if (editing || composing || event.isComposing) return;
        if (event.inputType === "historyUndo" || event.inputType === "historyRedo") closeMenu();
        else suggest();
    }, {capture: true});
    listen(field, "compositionstart", () => { composing = true; closeMenu(); paint(); });
    listen(field, "compositionend", () => { composing = false; schedulePaint(); });
    listen(field, "blur", closeMenu);
    listen(field, "pointerdown", closeMenu);
    listen(panel, "scroll", schedulePaint, {capture: true, passive: true});
    listen(view, "resize", schedulePaint);
    listen(menu, "mousedown", consume);
    listen(menu, "click", event => {
        const option = event.target.closest("[data-index]");
        if (option && menu.contains(option)) { consume(event); accept(Number(option.dataset.index)); }
    });
    const resize = new view.ResizeObserver(schedulePaint);
    resize.observe(field);
    const observer = new view.MutationObserver(records => {
        if (panel.classList.contains("fn__none") || !panel.contains(field)) dispose();
        else if (records.some(record => record.target === panel)) schedulePaint();
    });
    observer.observe(panel, {childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"]});

    function dispose() {
        if (disposed) return;
        disposed = true;
        abort.abort();
        resize.disconnect();
        observer.disconnect();
        if (frame) view.cancelAnimationFrame(frame);
        for (const name of aria.keys()) restore(name);
        field.classList.remove("math-input-assist__transparent");
        parent.classList.remove("math-input-assist__host");
        overlay.remove();
        menu.remove();
        onDispose();
    }
    schedulePaint();
    return dispose;
}

module.exports = class TexFlow extends Plugin {
    async onload() {
        this.settings = {...DEFAULTS};
        this.sessions = new Map();
        this.onOpen = ({detail}) => {
            const target = resolveFormulaField(detail);
            const previous = this.sessions.get(detail?.protyle);
            if (target && previous?.field === target.field) return;
            previous?.dispose();
            if (!target) return;
            const {panel, field, inline} = target;
            const dispose = attachEditor(panel, field, inline, () => this.settings, () => this.sessions.delete(detail.protyle));
            this.sessions.set(detail.protyle, {field, dispose});
        };
        this.onDestroy = ({detail}) => this.sessions.get(detail?.protyle)?.dispose();
        this.eventBus.on("open-noneditableblock", this.onOpen);
        this.eventBus.on("destroy-protyle", this.onDestroy);
        try {
            const stored = await this.loadData("settings.json");
            this.settings.quotes = stored?.quotes === true;
        } catch (error) { console.warn("TexFlow:", error); }
    }

    openSetting() {
        const field = document.createElement("input");
        field.className = "b3-switch";
        field.type = "checkbox";
        field.checked = this.settings.quotes;
        const title = this.i18n?.pairQuotes || "Auto-pair quotes";
        const setting = this.setting = new Setting({width: "420px", height: "auto", confirmCallback: () => {
            const settings = {quotes: field.checked};
            this.settings = settings;
            void this.saveData("settings.json", settings).catch(() => showMessage(
                this.i18n?.saveFailed || "Could not save TexFlow settings"));
        }});
        setting.addItem({title, actionElement: field});
        setting.open(this.displayName);
    }

    onunload() {
        this.eventBus.off("open-noneditableblock", this.onOpen);
        this.eventBus.off("destroy-protyle", this.onDestroy);
        for (const session of this.sessions.values()) session.dispose();
    }
};
