"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {test} = require("node:test");
const {runInNewContext} = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../index.js"), "utf8");
class Plugin {}
const mod = {exports: {}};
const {tokenize, pairEdit, deletePair, completionAt, completionEdit, resolveFormulaField, applyEdit, updateStops, COMMANDS} =
    runInNewContext(`(function(require, module, exports) {${source}
        return {tokenize, pairEdit, deletePair, completionAt, completionEdit, resolveFormulaField, applyEdit, updateStops, COMMANDS};
    })`)(name => { assert.equal(name, "siyuan"); return {Plugin}; }, mod, mod.exports);
const plain = value => JSON.parse(JSON.stringify(value));
const end = value => completionAt(value, value.length, value.length);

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
