"use strict";

const {Plugin, Setting, showMessage} = require("siyuan");

const DEFAULTS = {quotes: false};
const WORD = /[a-zA-Z]/;
const PAIRS = new Map([["{", "}"], ["[", "]"], ["(", ")"]]);
// «...» 标记空的参数停靠点，标记内的示例值只用于候选说明。
const raw = String.raw;
const twoRows = "  {«a»}\\\\\n  {«b»}";
const COMMAND_ALIASES = new Map([["quadd", "qquad"], ["widetilte", "widetilde"]]);
const DELIMITERS = [
    ["(", "(", ")", "圆括号", "parentheses"],
    ["[", "[", "]", "方括号", "square brackets"],
    ["{", "\\{", "\\}", "花括号", "braces"],
    ["\\langle", "\\langle", "\\rangle", "尖括号", "angle brackets"],
    ["\\lvert", "\\lvert", "\\rvert", "单竖线", "vertical bars"],
    ["\\lVert", "\\lVert", "\\rVert", "双竖线", "double vertical bars"],
    ["\\lfloor", "\\lfloor", "\\rfloor", "下取整括号", "floor brackets"],
    ["\\lceil", "\\lceil", "\\rceil", "上取整括号", "ceiling brackets"],
];
const DELIMITER_INPUT = /^(left|big|Big|bigg|Bigg)([([{]|\\[a-zA-Z]*)$/;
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
    ...[["widehat", "宽帽号", "Wide hat"], ["widetilde", "宽波浪号", "Wide tilde"],
        ["widecheck", "宽倒帽号", "Wide check"], ["tilde", "波浪号", "Tilde"],
        ["check", "倒帽号", "Check accent"], ["breve", "短音符", "Breve"],
        ["acute", "锐音符", "Acute accent"], ["grave", "重音符", "Grave accent"],
        ["dot", "上单点", "Dot above"], ["ddot", "上双点", "Two dots above"],
        ["dddot", "上三点", "Three dots above"], ["ddddot", "上四点", "Four dots above"],
        ["mathring", "上圆圈", "Ring above"], ["overbrace", "上花括号", "Overbrace"],
        ["underbrace", "下花括号", "Underbrace"], ["overgroup", "上弧线", "Overgroup"],
        ["undergroup", "下弧线", "Undergroup"], ["overrightarrow", "上方右箭头", "Right arrow above"],
        ["overleftarrow", "上方左箭头", "Left arrow above"], ["overleftrightarrow", "上方双向箭头", "Double-ended arrow above"],
        ["underrightarrow", "下方右箭头", "Right arrow below"], ["underleftarrow", "下方左箭头", "Left arrow below"],
        ["underleftrightarrow", "下方双向箭头", "Double-ended arrow below"],
        ["overleftharpoon", "上方左半箭头", "Left harpoon above"], ["overrightharpoon", "上方右半箭头", "Right harpoon above"],
        ["overlinesegment", "上方线段", "Line segment above"], ["underlinesegment", "下方线段", "Line segment below"],
        ["cancel", "斜线消去", "Cancel"], ["bcancel", "反斜线消去", "Backslash cancellation"],
        ["xcancel", "交叉线消去", "Cross out"]]
        .map(([name, zh, en]) => [name, zh, en, `${name}{«»}`]),
    ["overset", "上方标注", "Annotation above", "overset{«»}{«»}"],
    ["underset", "下方标注", "Annotation below", "underset{«»}{«»}"],
    ["stackrel", "关系符上方标注", "Annotation above relation", "stackrel{«»}{«»}"],
    ...["left", "big", "Big", "bigg", "Bigg"].flatMap(size => DELIMITERS.map(([key, open, close, zh, en]) =>
        [size + key, size === "left" ? `自动伸缩${zh}` : `成对${zh}`, `${size === "left" ? "Scalable" : "Sized"} ${en}`,
            `${size}${open}${WORD.test(open.at(-1)) ? " " : ""}«»\\${size === "left" ? "right" : size}${close}`])),
    ["right", "自动伸缩右定界符", "Scalable right delimiter", "right)"],
    ["quad", "间距（1 em）", "Space (1 em)"],
    ["qquad", "间距（2 em）", "Space (2 em)"],
    ["coloneqq", "定义为 ≔", "Defined as ≔"], ["eqqcolon", "反向定义 ≕", "Reverse definition ≕"],
    ["simeq", "近似等于 ≃", "Asymptotically equal ≃"], ["cong", "全等 ≅", "Congruent ≅"],
    ["propto", "成比例 ∝", "Proportional to ∝"], ["ll", "远小于 ≪", "Much less than ≪"],
    ["gg", "远大于 ≫", "Much greater than ≫"],
    ["land", "逻辑与 ∧", "Logical and ∧"], ["lor", "逻辑或 ∨", "Logical or ∨"],
    ["neg", "逻辑非 ¬", "Logical not ¬"], ["nexists", "不存在 ∄", "Does not exist ∄"],
    ["vdash", "可推出 ⊢", "Provable ⊢"], ["models", "语义蕴涵 ⊨", "Entails ⊨"],
    ["supset", "真超集 ⊃", "Proper superset ⊃"], ["supseteq", "超集或相等 ⊇", "Superset or equal ⊇"],
    ...[["langle", "左尖括号 ⟨", "Left angle bracket ⟨"], ["rangle", "右尖括号 ⟩", "Right angle bracket ⟩"],
        ["lbrace", "左花括号 {", "Left brace {"], ["rbrace", "右花括号 }", "Right brace }"],
        ["lfloor", "左下取整括号 ⌊", "Left floor bracket ⌊"], ["rfloor", "右下取整括号 ⌋", "Right floor bracket ⌋"],
        ["lceil", "左上取整括号 ⌈", "Left ceiling bracket ⌈"], ["rceil", "右上取整括号 ⌉", "Right ceiling bracket ⌉"],
        ["lvert", "左单竖线", "Left vertical bar"], ["rvert", "右单竖线", "Right vertical bar"],
        ["Vert", "双竖线", "Double vertical bar"], ["lVert", "左双竖线", "Left double vertical bar"],
        ["rVert", "右双竖线", "Right double vertical bar"]],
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
    const pattern = /(\\(?:begin|end))(\s*)(\{)([a-zA-Z]+\*?)(?=\})|\\(?:[a-zA-Z]+|[^\r\n])|%[^\r\n]*|[{}()[\]]|[\^_]|[0-9]+(?:\.[0-9]+)?|\p{L}+|[+\-−=<>*,!;:&/]+/gu;
    const tokens = [];
    let end = 0;
    for (const match of text.matchAll(pattern)) {
        if (match.index > end) tokens.push(["", text.slice(end, match.index)]);
        const token = match[0];
        if (match[1]) {
            tokens.push(["environment-command", match[1]]);
            if (match[2]) tokens.push(["", match[2]]);
            tokens.push(["delimiter", match[3]], ["environment-name", match[4]]);
        } else {
            const kind = token[0] === "\\" ? "command" : token[0] === "%" ? "comment" :
                token === "_" || token === "^" ? "script" : /^[{}()[\]]$/.test(token) ? "delimiter" :
                    /^[0-9]/.test(token) ? "number" : /^\p{L}/u.test(token) ? "variable" : "operator";
            tokens.push([kind, token]);
        }
        end = match.index + token.length;
    }
    if (end < text.length) tokens.push(["", text.slice(end)]);
    return tokens;
}

const SELECTION_PAIRS = new Map([...PAIRS, ...DELIMITERS.slice(2).map(([, open, close]) => [open, close]),
    ["\\lbrace", "\\rbrace"]]);
const SELECTION_CLOSERS = new Set(SELECTION_PAIRS.values());

function bracketPairs(tokens) {
    const stack = [];
    const pairs = [];
    let offset = 0;
    for (const [index, [kind, token]] of tokens.entries()) {
        if (kind === "command" || kind === "delimiter") {
            if (SELECTION_PAIRS.has(token)) {
                stack.push({close: SELECTION_PAIRS.get(token), start: offset, innerStart: offset + token.length,
                    index, depth: stack.length});
            } else if (SELECTION_CLOSERS.has(token)) {
                const open = stack.pop();
                if (open?.close === token) {
                    pairs.push({start: open.start, innerStart: open.innerStart, innerEnd: offset,
                        end: offset + token.length, openIndex: open.index, closeIndex: index, depth: open.depth});
                } else {
                    stack.length = 0;
                }
            }
        }
        offset += token.length;
    }
    return pairs;
}

function activeBracketPair(pairs, start, end) {
    // 内层括号先闭合；选区完全位于括号内才高亮该对。
    return pairs.find(pair => pair.innerStart <= start && end <= pair.innerEnd);
}

function expandSelection(text, start, end) {
    let best;
    const consider = (left, right) => {
        if (left <= start && right >= end && (left < start || end < right) &&
            (!best || right - left < best.end - best.start)) best = {start: left, end: right};
    };
    for (const pair of bracketPairs(tokenize(text))) {
        consider(pair.innerStart, pair.innerEnd);
        consider(pair.start, pair.end);
    }
    consider(0, text.length);
    return best;
}

function isExpandSelectionShortcut(event) {
    return (event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey &&
        (event.code === "BracketLeft" || event.key === "[" || event.key === "{");
}

function completionRank(name, query) {
    if (name === query) return query === "begin" ? 2 : 0;
    if (name.startsWith(query)) return 1;
    const environment = /^begin\{([a-zA-Z]+)\}$/.exec(name);
    if (environment && query.startsWith("begin{")) query = query.slice(6);
    if (!/^[a-zA-Z]{2,}$/.test(query) || (!environment && !/^[a-zA-Z]+$/.test(name))) return Infinity;
    const command = (environment?.[1] ?? name).toLowerCase();
    const needle = query.toLowerCase();
    if (environment && command.startsWith(needle)) return 2;
    if (command.includes(needle)) return 3;
    if (needle.length < 3) return Infinity;
    let next = 0;
    for (const letter of command) {
        if (letter === needle[next] && ++next === needle.length) return 4;
    }
    return Infinity;
}

function completionAt(text, start, end, inline = false) {
    if (start !== end || inComment(text, start)) return null;
    const match = /\\(begin\{[a-zA-Z]*|(?:left|big|Big|bigg|Bigg)(?:[([{]|\\[a-zA-Z]*)|[a-zA-Z]*)$/.exec(text.slice(0, start));
    if (!match || match.index + match[0].length !== start || escapedAt(text, match.index)) return null;
    const prefix = COMMAND_ALIASES.get(match[1]) ?? match[1];
    let stop = end;
    const environment = prefix.startsWith("begin{");
    if (!DELIMITER_INPUT.test(prefix) || /\\[a-zA-Z]*$/.test(prefix)) {
        while (stop < text.length && WORD.test(text[stop])) stop++;
    }
    if (environment && text[stop] === "}") stop++;
    const limit = prefix.startsWith("beg") ? 12 : 8;
    const matches = COMMANDS.filter(({name}) => !(inline && (name === "begin{align}" || name === "begin{equation}")))
        .map(command => ({command, rank: completionRank(command.name, prefix)}))
        .filter(({rank}) => Number.isFinite(rank))
        .sort((a, b) => a.rank - b.rank)
        .slice(0, limit)
        .map(({command}) => command);
    return matches.length ? {start: match.index, end: stop, matches} : null;
}

function completionEdit(text, completion, command) {
    let {template} = command;
    let end = completion.end;
    const suffix = text.slice(end);
    const environment = /^begin\{([a-zA-Z]+)\}$/.exec(command.name);
    const delimiter = DELIMITER_INPUT.exec(command.name);
    if (environment) {
        const existing = /^\{([a-zA-Z]*)\}/.exec(suffix);
        if (existing) end += existing[0].length;
        const previous = existing?.[1] || /^\\begin\{([a-zA-Z]+)\}$/.exec(text.slice(completion.start, end))?.[1];
        // 已有环境时维持 begin/end 一致，也不重复插入环境内容。
        if (previous && text.slice(end).includes(`\\end{${previous}}`)) return null;
    } else if (/^[{[(^_]/.test(suffix) && /^[a-zA-Z]+$/.test(command.name)) {
        template = "\\" + command.name;
    } else if (delimiter) {
        const typed = DELIMITER_INPUT.exec(text.slice(completion.start + 1, end));
        const [key, , close] = DELIMITERS.find(([key]) => key === delimiter[2]);
        const closing = `\\${delimiter[1] === "left" ? "right" : delimiter[1]}${close}`;
        if (suffix.trimStart().startsWith(closing)) return null;
        if (typed && PAIRS.has(typed[2]) && suffix.startsWith(PAIRS.get(typed[2]))) end++;
        else if (!typed && PAIRS.has(key) && suffix.startsWith(key + PAIRS.get(key))) end += 2;
        else if (/^[{[(]/.test(suffix) || (!typed && suffix.startsWith("\\"))) return null;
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
    const isQuote = key === '"' || key === "'";
    if (start !== end) {
        const close = isQuote || key === "`" ? key : PAIRS.get(key);
        return close ? {start, end, text: key + text.slice(start, end) + close,
            caret: start + 1, selectionEnd: end + 1} : null;
    }
    if (escapedAt(text, start) || inComment(text, start)) return null;
    const quote = quotes && isQuote;
    if (text[start] === key && (quote || "}])".includes(key))) return {caret: start + 1};
    // 单引号紧跟变量时表示导数；连续输入 f'' 也应走原生输入。
    if (quote && key === "'" && /[\p{L}\p{N}'})\]]/u.test(text[start - 1] || "")) return null;
    const close = quote ? key : PAIRS.get(key);
    return close ? {start, end, text: key + close,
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

function caretRect(source, offset) {
    const doc = source.ownerDocument;
    const walker = doc.createTreeWalker(source, doc.defaultView.NodeFilter.SHOW_TEXT);
    let node;
    let end = 0;
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (!text.length) continue;
        node = text;
        end += text.length;
        if (offset < end) break;
    }
    if (!node || offset > end || offset < 0) return null;
    const range = doc.createRange();
    range.setStart(node, offset - end + node.length);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    return rect.height > 0 ? rect : null;
}

function menuPlacement(anchor, viewport, width, height) {
    const margin = 4;
    const gap = 4;
    const below = Math.max(0, viewport.bottom - margin - anchor.bottom - gap);
    const above = Math.max(0, anchor.top - gap - viewport.top - margin);
    const down = below >= height || below >= above;
    const maxHeight = Math.min(height, down ? below : above);
    return {
        left: Math.max(viewport.left + margin, Math.min(anchor.left, viewport.right - width - margin)),
        top: down ? anchor.bottom + gap : anchor.top - gap - maxHeight,
        maxHeight,
    };
}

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
    let pairs = [];
    let highlighted;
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
        if (rendered !== field.value) {
            rendered = field.value;
            const tokens = tokenize(rendered);
            pairs = bracketPairs(tokens);
            highlighted = undefined;
            source.replaceChildren(...tokens.map(([kind, text]) => {
                if (!kind) return doc.createTextNode(text);
                const span = doc.createElement("span");
                span.className = `math-input-assist__${kind}`;
                span.textContent = text;
                return span;
            }), doc.createTextNode(rendered.endsWith("\n") ? "\u200b" : ""));
            for (const {depth, openIndex, closeIndex} of pairs) {
                const style = `math-input-assist__bracket-${depth % 2}`;
                source.childNodes[openIndex].classList.add(style);
                source.childNodes[closeIndex].classList.add(style);
            }
        }
        const active = doc.activeElement === field ? activeBracketPair(pairs, field.selectionStart, field.selectionEnd) : undefined;
        if (active !== highlighted) {
            for (const [pair, enabled] of [[highlighted, false], [active, true]]) {
                if (!pair) continue;
                for (const index of [pair.openIndex, pair.closeIndex]) {
                    source.childNodes[index].classList.toggle("math-input-assist__active-bracket", enabled);
                }
            }
            highlighted = active;
        }
    }

    function positionMenu() {
        if (menu.hidden) return;
        const rect = field.getBoundingClientRect();
        const bounds = field.closest(".protyle-util__scroll")?.getBoundingClientRect() || rect;
        const bottom = Math.min(bounds.bottom, rect.bottom);
        const top = Math.max(bounds.top, rect.top);
        const visual = view.visualViewport;
        const viewport = visual ? {left: visual.offsetLeft, top: visual.offsetTop,
            right: visual.offsetLeft + visual.width, bottom: visual.offsetTop + visual.height} :
            {left: 0, top: 0, right: view.innerWidth, bottom: view.innerHeight};
        if (bottom <= top || bottom <= viewport.top || top >= viewport.bottom) return closeMenu();
        const caret = overlay.hidden ? null : caretRect(source, field.selectionEnd);
        const anchor = caret && caret.bottom > Math.max(top, viewport.top) && caret.top < Math.min(bottom, viewport.bottom)
            ? {left: Math.max(rect.left, Math.min(caret.left, rect.right)), top: Math.max(top, caret.top),
                bottom: Math.min(bottom, caret.bottom)} :
            {left: rect.left, top: Math.max(top, viewport.top), bottom: Math.min(bottom, viewport.bottom)};
        menu.style.maxWidth = `${Math.max(0, viewport.right - viewport.left - 8)}px`;
        const preferredHeight = Math.min(320, menu.scrollHeight + menu.offsetHeight - menu.clientHeight);
        const placement = menuPlacement(anchor, viewport, menu.offsetWidth, preferredHeight);
        if (placement.maxHeight < 16) return closeMenu();
        menu.style.maxHeight = `${placement.maxHeight}px`;
        menu.style.zIndex = String((Number(view.getComputedStyle(panel).zIndex) || 1) + 1);
        menu.style.left = `${placement.left}px`;
        menu.style.top = `${placement.top}px`;
        keepSelectedVisible();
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

    function keepSelectedVisible() {
        const option = menu.children[selected];
        if (!option) return;
        if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
        else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight) {
            menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
        }
    }

    function select(index) {
        selected = index;
        Array.from(menu.children).forEach((child, i) => child.setAttribute("aria-selected", String(i === index)));
        field.setAttribute("aria-activedescendant", menu.children[index].id);
        keepSelectedVisible();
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
            option.append(name, description);
            return option;
        }));
        menu.hidden = false;
        menu.scrollTop = 0;
        select(0);
        schedulePaint();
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
        if (composing || event.isComposing || event.keyCode === 229) return;
        if (isExpandSelectionShortcut(event)) {
            consume(event);
            closeMenu();
            snippet = undefined;
            const selection = expandSelection(field.value, field.selectionStart, field.selectionEnd);
            if (selection) field.setSelectionRange(selection.start, selection.end);
            return;
        }
        if (event.ctrlKey || event.metaKey || event.altKey) return;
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
    listen(field, "focus", schedulePaint);
    listen(field, "blur", () => { closeMenu(); schedulePaint(); });
    listen(doc, "selectionchange", event => {
        if (doc.activeElement === field && (event.target === doc || event.target === field)) schedulePaint();
    });
    listen(field, "pointerdown", closeMenu);
    listen(view, "scroll", event => {
        if (event.target !== menu) schedulePaint();
    }, {capture: true, passive: true});
    listen(view, "resize", schedulePaint);
    if (view.visualViewport) {
        listen(view.visualViewport, "resize", schedulePaint);
        listen(view.visualViewport, "scroll", schedulePaint);
    }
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
