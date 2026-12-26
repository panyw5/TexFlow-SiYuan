"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {test} = require("node:test");
const {runInNewContext} = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../index.js"), "utf8");
class Plugin {}
const mod = {exports: {}};
const {tokenize, pairEdit, deletePair, completionAt, completionEdit, resolveFormulaField, applyEdit, updateStops, COMMANDS,
    caretRect, menuPlacement, expandSelection, isExpandSelectionShortcut, bracketPairs, activeBracketPair} =
    runInNewContext(`(function(require, module, exports) {${source}
        return {tokenize, pairEdit, deletePair, completionAt, completionEdit, resolveFormulaField, applyEdit, updateStops, COMMANDS,
            caretRect, menuPlacement, expandSelection, isExpandSelectionShortcut, bracketPairs, activeBracketPair};
    })`)(name => { assert.equal(name, "siyuan"); return {Plugin}; }, mod, mod.exports);
const plain = value => JSON.parse(JSON.stringify(value));
const end = value => completionAt(value, value.length, value.length);

test("参考配色区分环境、变量、数字和运算符，保持源码与括号位置", () => {
    const text = String.raw`\begin{align*}\frac{2.5}{(x_1+y)}\end{align*} % \begin{fake}`;
    const tokens = tokenize(text);
    assert.equal(tokens.map(([, value]) => value).join(""), text);
    for (const [kind, value] of [["environment-command", "\\begin"], ["environment-command", "\\end"],
        ["environment-name", "align*"], ["command", "\\frac"], ["number", "2.5"],
        ["variable", "x"], ["operator", "+"], ["script", "_"], ["comment", "% \\begin{fake}"]]) {
        assert.ok(tokens.some(([category, token]) => category === kind && token === value), value);
    }
    const position = text.indexOf("x");
    const pair = activeBracketPair(bracketPairs(tokens), position, position);
    assert.equal(pair.depth, 1);
    assert.equal(text.slice(pair.start, pair.end), "(x_1+y)");
});

test("括号高亮随光标切换，只标记最近的完整括号对", () => {
    const text = String.raw`z+(\bigg[x+{y}\bigg]+\langle w\rangle)`;
    const tokens = tokenize(text);
    const pairs = bracketPairs(tokens);
    for (const [letter, open, close] of [["y", "{", "}"], ["x", "[", "]"], ["w", "\\langle", "\\rangle"]]) {
        const position = text.indexOf(letter);
        const match = activeBracketPair(pairs, position, position);
        assert.equal(tokens[match.openIndex][1], open);
        assert.equal(tokens[match.closeIndex][1], close);
    }
    assert.equal(activeBracketPair(pairs, 0, 0), undefined);
    assert.equal(activeBracketPair(pairs, 0, text.length), undefined);
    assert.deepEqual(plain(bracketPairs(tokenize("(x % )"))), []);
    assert.deepEqual(plain(bracketPairs(tokenize("([x)]"))), []);
});

test("扩展选区从最内层括号内容逐步扩展到整条公式", () => {
    const text = "z+({x+y})";
    let selection = {start: 5, end: 5};
    for (const expected of ["x+y", "{x+y}", "({x+y})", text]) {
        selection = expandSelection(text, selection.start, selection.end);
        assert.equal(text.slice(selection.start, selection.end), expected);
    }
    assert.equal(expandSelection(text, 0, text.length), undefined);
});

test("扩展选区识别 LaTeX 定界符，并忽略注释中的括号", () => {
    const text = "z+\\langle x % )\n+y\\rangle";
    const x = text.indexOf("x");
    const inner = expandSelection(text, x, x + 1);
    assert.equal(text.slice(inner.start, inner.end), " x % )\n+y");
    const outer = expandSelection(text, inner.start, inner.end);
    assert.equal(text.slice(outer.start, outer.end), text.slice(2));
    assert.deepEqual(plain(expandSelection("x+y", 1, 1)), {start: 0, end: 3});
});

test("扩选快捷键支持 Cmd 和 Ctrl，并识别 Shift 后的左花括号键值", () => {
    assert.equal(isExpandSelectionShortcut({metaKey: true, shiftKey: true, code: "BracketLeft"}), true);
    assert.equal(isExpandSelectionShortcut({ctrlKey: true, shiftKey: true, key: "{"}), true);
    assert.equal(isExpandSelectionShortcut({ctrlKey: true, shiftKey: true, altKey: true, key: "["}), false);
    assert.equal(isExpandSelectionShortcut({metaKey: true, shiftKey: true, code: "BracketRight"}), false);
});

test("定义、近似与逻辑符号按标准命令补全", () => {
    for (const [prefix, name] of [["colon", "coloneqq"], ["sime", "simeq"], ["neg", "neg"],
        ["land", "land"], ["lor", "lor"], ["vdash", "vdash"], ["nexists", "nexists"]]) {
        const text = "\\" + prefix;
        const next = end(text);
        assert.equal(next.matches[0].name, name);
        const edit = completionEdit(text, next, next.matches[0]);
        assert.equal(edit.text, "\\" + name);
        assert.equal(edit.stops.length, 0);
    }
});

test("菜单贴住光标行，优先向下，空间不足时向上或限制高度", () => {
    const viewport = {left: 0, top: 0, right: 800, bottom: 600};
    assert.deepEqual(plain(menuPlacement({left: 230, top: 180, bottom: 200}, viewport, 360, 180)),
        {left: 230, top: 204, maxHeight: 180});
    assert.deepEqual(plain(menuPlacement({left: 740, top: 510, bottom: 530}, viewport, 360, 180)),
        {left: 436, top: 326, maxHeight: 180});
    assert.deepEqual(plain(menuPlacement({left: 230, top: 280, bottom: 300}, viewport, 360, 320)),
        {left: 230, top: 304, maxHeight: 292});
    assert.deepEqual(plain(menuPlacement({left: 230, top: 310, bottom: 330}, viewport, 360, 320)),
        {left: 230, top: 4, maxHeight: 302});
});

test("光标测量将源码偏移映射到高亮文本节点，含行末空行", () => {
    const nodes = [{length: 3}, {length: 5}, {length: 1}];
    let measured;
    const source = {ownerDocument: {
        defaultView: {NodeFilter: {SHOW_TEXT: 4}},
        createTreeWalker: () => { let index = 0; return {nextNode: () => nodes[index++]}; },
        createRange: () => ({setStart: (...args) => { measured = args; }, collapse() {},
            getBoundingClientRect: () => ({height: 20})}),
    }};
    assert.equal(caretRect(source, 4).height, 20);
    assert.deepEqual(measured, [nodes[1], 1]);
    caretRect(source, 8);
    assert.deepEqual(measured, [nodes[2], 0]);
    assert.equal(caretRect(source, 10), null);
});

test("宿主 CommonJS 包装下导出 Plugin 子类", () => {
    assert.ok(mod.exports.prototype instanceof Plugin);
});

test("高亮保留全部源码，识别转义百分号、注释和上下标", () => {
    const input = String.raw`\frac{x_1}{\%} % \sqrt{y}` + "\n";
    const tokens = plain(tokenize(input));
    assert.equal(tokens.map(([, value]) => value).join(""), input);
    assert.ok(tokens.some(([kind, value]) => kind === "command" && value === "\\%"));
    assert.ok(tokens.some(([kind, value]) => kind === "comment" && value === "% \\sqrt{y}"));
    assert.ok(tokens.some(([kind, value]) => kind === "script" && value === "_"));
    assert.ok(tokens.some(([kind, value]) => kind === "delimiter" && value === "{"));
});

test("括号包裹选区、跳过右括号并删除空对", () => {
    assert.deepEqual(plain(pairEdit("a+b", 0, 3, "{", false)),
        {start: 0, end: 3, text: "{a+b}", caret: 1, selectionEnd: 4});
    assert.deepEqual(plain(pairEdit("[]", 1, 1, "]", false)), {caret: 2});
    assert.deepEqual(plain(deletePair("x()", 2, 2, false)), {start: 1, end: 3, text: "", caret: 1});
    assert.equal(deletePair("x(a)", 2, 2, false), null);
});

test("注释、转义和导数记号不触发错误配对", () => {
    assert.equal(pairEdit("% hi", 4, 4, "(", false), null);
    assert.equal(pairEdit("\\", 1, 1, "{", false), null);
    assert.equal(pairEdit("f'", 2, 2, "'", true), null);
    assert.equal(pairEdit("", 0, 0, '"', false), null);
    assert.equal(pairEdit("", 0, 0, '"', true).text, '""');
});

test("六种定界符包裹选区并保留选中内容，不受引号配对设置影响", () => {
    for (const [key, close] of [["(", ")"], ["[", "]"], ["{", "}"], ['"', '"'], ["'", "'"], ["`", "`"]]) {
        assert.deepEqual(plain(pairEdit("% x\ny", 2, 5, key, false)),
            {start: 2, end: 5, text: key + "x\ny" + close, caret: 3, selectionEnd: 6});
    }
    assert.equal(pairEdit("", 0, 0, "`", true), null);
    assert.equal(pairEdit("xy", 0, 2, ")", true), null);
});

test("命令补全替换完整命令，保留已有参数，模板光标进入第一个参数", () => {
    const current = end("x+\\fr");
    assert.equal(current.matches[0].name, "frac");
    assert.deepEqual(plain(completionEdit("x+\\fr", current, current.matches[0])),
        {start: 2, end: 5, text: "\\frac{}{}", caret: 8, selectionEnd: 8,
            stops: [{start: 8, end: 8}, {start: 10, end: 10}], exit: 11});
    const existing = "\\frca{a}{b}";
    const partial = completionAt(existing, 3, 3);
    assert.deepEqual(plain(completionEdit(existing, partial, partial.matches[0])),
        {start: 0, end: 5, text: "\\frac", caret: 5, selectionEnd: 5, stops: [], exit: 5});
    assert.equal(end("% \\fr"), null);
    assert.equal(end("\\\\fr"), null);
    assert.equal(end("% a\n\\fr").matches[0].name, "frac");
    assert.equal(end("\\sq").matches[0].name, "sqrt");
});

test("模糊补全匹配命令片段和子序列，优先显示精确及前缀匹配", () => {
    const query = "x+\\cal";
    const next = completionAt(query, query.length, query.length, true);
    assert.equal(next.matches[0].name, "mathcal");
    const change = completionEdit(query, next, next.matches[0]);
    assert.equal(query.slice(0, change.start) + change.text, "x+\\mathcal{}");
    assert.equal(change.caret, "x+\\mathcal{".length);
    assert.equal(end("\\mcl").matches[0].name, "mathcal");
    assert.equal(end("\\frac").matches[0].name, "frac");
    assert.equal(end("\\fr").matches[0].name, "frac");
    assert.ok(!end("\\c").matches.some(command => command.name === "mathcal"));
    assert.equal(end("% \\cal"), null);
    assert.equal(end("\\\\cal"), null);
    assert.ok(end("\\begin").matches[0].name.startsWith("begin{"));
    assert.equal(end("\\begin{mtr").matches[0].name, "begin{matrix}");
});

test("环境简称在行内和块级公式中补全为完整模板", () => {
    for (const inline of [false, true]) {
        for (const query of ["\\bm", "\\bma", "\\bmx", "\\begin{bma"]) {
            const text = "x+" + query;
            const next = completionAt(text, text.length, text.length, inline);
            assert.equal(next.matches[0].name, "begin{bmatrix}", query);
            const edit = completionEdit(text, next, next.matches[0]);
            assert.equal(edit.start, 2);
            assert.equal(edit.end, text.length);
            assert.equal(edit.text, "\\begin{bmatrix}\n  {}\\\\\n  {}\n\\end{bmatrix}");
        }
    }
    assert.equal(end("\\cas").matches[0].name, "begin{cases}");
    const inlineMatches = completionAt("\\equ", 4, 4, true).matches;
    assert.equal(inlineMatches[0].name, "equiv");
    assert.ok(!inlineMatches.some(command => command.name === "begin{equation}"));
});

test("修饰命令补全留空，支持宽波浪号别名、已有参数与双参数标注", () => {
    for (const [query, name] of [["wide", "widehat"], ["widet", "widetilde"], ["widetilte", "widetilde"],
        ["ddot", "ddot"], ["overr", "overrightarrow"], ["underb", "underbrace"], ["xcancel", "xcancel"]]) {
        const text = "\\" + query;
        const next = end(text);
        assert.equal(next.matches[0].name, name);
        const edit = completionEdit(text, next, next.matches[0]);
        assert.equal(edit.text, `\\${name}{}`);
        assert.equal(edit.caret, edit.text.length - 1);
        assert.equal(edit.stops.length, 1);
    }
    const next = end("\\widetilte");
    assert.equal(completionEdit("\\widetilte{x}", next, next.matches[0]).text, "\\widetilde");
    for (const name of ["overset", "underset", "stackrel"]) {
        const text = "\\" + name;
        const menu = end(text);
        const edit = completionEdit(text, menu, menu.matches[0]);
        assert.equal(edit.text, text + "{}{}");
        assert.deepEqual(plain(edit.stops.map(stop => stop.start)), [text.length + 1, text.length + 3]);
    }
});

test("间距命令补全使用标准拼写，并支持 quadd 别名", () => {
    for (const [query, expected] of [["qua", "quad"], ["quad", "quad"], ["qquad", "qquad"], ["quadd", "qquad"]]) {
        const text = "x+\\" + query;
        const next = end(text);
        assert.equal(next.matches[0].name, expected);
        const change = completionEdit(text, next, next.matches[0]);
        assert.equal(text.slice(0, change.start) + change.text + text.slice(change.end), "x+\\" + expected);
        assert.equal(change.stops.length, 0);
    }
});

test("常用定界符可单独插入，成对模板将光标放入括号并处理已有的空括号", () => {
    const raw = String.raw;
    for (const name of ["langle", "rangle", "lfloor", "rceil", "lVert", "rVert", "lbrace"]) {
        const query = "\\" + name;
        const next = end(query);
        assert.equal(next.matches[0].name, name);
        assert.equal(completionEdit(query, next, next.matches[0]).text, query);
    }
    for (const [text, position, name, expected, left] of [
        [raw`\bigg`, 5, "bigg(", raw`\bigg(\bigg)`, raw`\bigg(`],
        [raw`\bigg[]`, 6, "bigg[", raw`\bigg[\bigg]`, raw`\bigg[`],
        [raw`\bigg[]`, 5, "bigg[", raw`\bigg[\bigg]`, raw`\bigg[`],
        [raw`\Bigg{}`, 6, "Bigg{", raw`\Bigg\{\Bigg\}`, raw`\Bigg\{`],
        [raw`\left\lang`, 10, raw`left\langle`, raw`\left\langle \right\rangle`, raw`\left\langle `],
    ]) {
        const next = completionAt(text, position, position);
        const command = next.matches.find(item => item.name === name);
        assert.ok(command, name);
        const change = completionEdit(text, next, command);
        assert.equal(change.text + text.slice(change.end), expected);
        assert.equal(change.caret, left.length);
        assert.deepEqual(plain(change.stops), [{start: left.length, end: left.length}]);
    }
    const existing = raw`\bigg[\bigg]`;
    const next = completionAt(existing, 6, 6);
    assert.equal(completionEdit(existing, next, next.matches[0]), null);
});

test("独立 TexFlow 的环境和定界符可搜索，并提供说明与示例", () => {
    const value = "\\begin{pma}";
    const next = completionAt(value, value.length - 1, value.length - 1);
    const command = next.matches[0];
    assert.equal(command.name, "begin{pmatrix}");
    assert.equal(command.zh, "圆括号矩阵");
    assert.match(command.example, /\{a\}/);
    const change = completionEdit(value, next, command);
    assert.equal(change.end, value.length);
    assert.equal(change.text, "\\begin{pmatrix}\n  {}\\\\\n  {}\n\\end{pmatrix}");
    assert.deepEqual(plain(change.stops), [19, 26].map(start => ({start, end: start})));
    const inline = completionAt(value, value.length - 1, value.length - 1, true);
    assert.equal(completionEdit(value, inline, inline.matches[0]).text, change.text);
    assert.equal(completionAt("\\begin{equ", 10, 10, true), null);
    const existing = "\\begin{pmatrix}x\\end{pmatrix}";
    const match = completionAt(existing, 10, 10);
    assert.equal(completionEdit(existing, match, match.matches[0]), null);
    const pairing = completionAt("\\left()", 6, 6);
    assert.equal(completionEdit("\\left()", pairing, pairing.matches[0]).text, "\\left(\\right)");
    assert.equal(completionEdit("\\left()", pairing, pairing.matches[0]).end, 7);
});

test("输入长参数后重定位后续停靠点，回到前一参数时继续跟踪", () => {
    const value = "\\fr";
    const next = end(value);
    const change = completionEdit(value, next, next.matches[0]);
    const session = {index: 0, stops: change.stops, exit: change.exit, value: change.text};
    assert.equal(updateStops(session, "\\frac{a+b}{}"), true);
    assert.deepEqual(plain(session.stops), [{start: 6, end: 9}, {start: 11, end: 11}]);
    session.index++;
    assert.equal(updateStops(session, "\\frac{a+b}{c}"), true);
    session.index--;
    assert.equal(updateStops(session, "\\frac{x}{c}"), true);
    assert.deepEqual(plain(session.stops), [{start: 6, end: 7}, {start: 9, end: 10}]);
    assert.equal(session.exit, 11);
    assert.equal(updateStops(session, "y+\\frac{x}{c}"), false);
});

test("对齐环境保留换行和两个空组，第二个跳转点随第一行输入移动", () => {
    const value = "\\begin{ali";
    const next = end(value);
    const command = next.matches.find(item => item.name === "begin{align}");
    assert.match(command.example, /\{a\}/);
    const change = completionEdit(value, next, command);
    const prefix = "\\begin{align}\n";
    assert.equal(change.text, prefix + "  {}\\\\\n  {}\n\\end{align}");
    const positions = [3, 10].map(offset => prefix.length + offset);
    assert.deepEqual(plain(change.stops), positions.map(start => ({start, end: start})));
    const session = {index: 0, stops: change.stops, exit: change.exit, value: change.text};
    assert.equal(updateStops(session, change.text.slice(0, positions[0]) + "u+v" + change.text.slice(positions[0])), true);
    assert.deepEqual(plain(session.stops), positions.map((start, i) => ({start: i ? start + 3 : start, end: start + 3})));
});

test("所有命令的模板参数均留空，参数位置仍可用于跳转", () => {
    for (const command of COMMANDS) {
        const text = "\\" + command.name;
        const change = completionEdit(text, {start: 0, end: text.length}, command);
        assert.equal(change.text, command.template.replace(/«[^»]*»/g, ""), command.name);
        assert.equal(change.stops.length, [...command.template.matchAll(/«[^»]*»/g)].length, command.name);
        assert.ok(change.stops.every(stop => stop.start === stop.end), command.name);
    }
    for (const [prefix, expected] of [["int", "\\int_{}^{} \\,d"], ["sum", "\\sum_{}^{} "],
        ["sin", "\\sin()"], ["mathbb", "\\mathbb{}"]]) {
        const text = "\\" + prefix;
        const next = end(text);
        assert.equal(completionEdit(text, next, next.matches[0]).text, expected);
    }
});

test("只增强已打开且可编辑的原生公式文本域", () => {
    const field = {tagName: "TEXTAREA"};
    const panel = {isConnected: true, classList: {contains: () => false}, querySelector: () => field};
    const detail = {toolbar: {subElement: panel}, protyle: {}, renderElement: {getAttribute: () => "a inline-math"}};
    assert.equal(resolveFormulaField(detail).field, field);
    detail.renderElement.getAttribute = () => "NodeMathBlock";
    assert.equal(resolveFormulaField(detail).panel, panel);
    field.readOnly = true;
    assert.equal(resolveFormulaField(detail), null);
    field.readOnly = false;
    detail.renderElement.getAttribute = () => "NodeHTMLBlock";
    assert.equal(resolveFormulaField(detail), null);
    assert.equal(resolveFormulaField(), null);
});

test("原生撤销栈接口不可用时，回退仍派发原生预览所需的输入事件", () => {
    const notifications = [];
    const field = {
        ownerDocument: {execCommand: () => false, defaultView: {Event}},
        setSelectionRange: (...args) => notifications.push(args),
        setRangeText: (...args) => notifications.push(args),
        dispatchEvent: event => notifications.push([event.type, event.bubbles]),
    };
    applyEdit(field, {start: 0, end: 3, text: "\\frac{}{}", caret: 6});
    assert.deepEqual(notifications, [[0, 3], ["\\frac{}{}", 0, 3, "end"], ["input", true], [6, 6]]);
});
