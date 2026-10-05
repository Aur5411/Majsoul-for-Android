/**
 * Geometry checks for the rank-up corner close button.
 *
 * The numbers come from a real "雀力向上" screen, not from guessing: the
 * capture is 474x212 with the game frame filling it, and the red X sits at
 * x=348 (73.4% of the width) and y=30 (14.2% of the height). The glyph is only
 * a few pixels across, roughly 1% of the frame width, and the vertical "关闭"
 * caption hangs just below it.
 *
 * The point of pinning this to measurements is that the popup owns the whole
 * viewport: if the close control is not found, navigation has nothing to click
 * and the auto-battle loop freezes on that page.
 */
"use strict";

var fs = require("fs");
var path = require("path");
var vm = require("vm");

var PASSED = 0;
var FAILED = 0;

function check(name, ok, detail) {
  if (ok) {
    PASSED += 1;
    console.log("  PASS  " + name);
  } else {
    FAILED += 1;
    console.log("  FAIL  " + name + (detail ? " -> " + detail : ""));
  }
}

var SOURCE = path.join(__dirname, "..", "..", "assets", "web", "auto-battle.js");
var src = fs.readFileSync(SOURCE, "utf8");

// Pull just the detection routine out and run it against synthetic trees, so
// the assertions exercise the shipped thresholds rather than a copy of them.
var start = src.indexOf("function addCornerCloseButton(");
if (start < 0) {
  console.error("addCornerCloseButton not found in auto-battle.js");
  process.exit(1);
}
var end = src.indexOf("\n  function addKnownButtons(", start);
var body = src.slice(start, end);

var visible = function () { return true; };
var canClick = function () { return true; };
var labelOf = function () { return ""; };
var childrenOf = function (node) { return (node && node._children) || []; };

var sandbox = {
  Math: Math, Number: Number, Array: Array, Object: Object, console: console,
  childrenOf: childrenOf, canClick: canClick, labelOf: labelOf, visible: visible
};
vm.createContext(sandbox);
vm.runInContext(
  "var collectButtons;" + body.replace(/function addCornerCloseButton/,
    "function addCornerCloseButton") + "\ncollectButtons = addCornerCloseButton;",
  sandbox, { filename: "corner.js" });
// addCornerCloseButton(root, output) fills `output`; wrap it so the tests can
// just read the result.
var find = function (root, output) {
  sandbox.collectButtons(root, output);
  return output;
};

function host(children, w, h) {
  return { name: "UI_RankUp", width: w, height: h, _children: children };
}
function node(name, x, y, w, h) {
  return { name: name, x: x, y: y, width: w, height: h, _children: [] };
}

console.log("\n[1] the measured rank-up X is found");
// Map the 474x212 capture onto a 1080x1920 overlay, the same way the live
// screen scales: horizontal factor from width, vertical from height.
var W = 1080, H = 1920;
var sx = W / 474, sy = H / 212;
var measured = node("btn_unknown",
  348 * sx - 3 * sx, 30 * sy - 3 * sy, 6 * sx, 6 * sy);
var hit = find(host([measured], W, H), []);
check("tiny top-strip glyph on the right half is picked",
  hit.length === 1, JSON.stringify(hit.map(function (c) { return c.label; })));
check("it is reported as 关闭",
  hit.length === 1 && hit[0].label === "关闭",
  hit.length ? hit[0].label : "none");

console.log("\n[2] a full-width banner in the same strip is rejected");
var banner = node("banner", 0, 120, W, 140);
check("full-width node rejected", find(host([banner], W, H), []).length === 0);

console.log("\n[3] a small button in the lower half is rejected");
var footer = node("footer", 900, 1800, 60, 60);
check("bottom-half node rejected", find(host([footer], W, H), []).length === 0);

console.log("\n[4] a small button on the left half is rejected");
var left = node("leftGlyph", 40, 100, 50, 50);
check("left-half node rejected", find(host([left], W, H), []).length === 0);

console.log("\n[5] the glyph nearest the corner wins");
var several = [
  node("mid", 640, 260, 50, 50),
  node("near", 1010, 30, 50, 50)
];
var best = find(host(several, W, H), []);
check("picked the corner-most one",
  best.length === 1 && best[0].node.name === "near",
  best.length ? best[0].node.name : "none");

console.log("\n[6] a landscape overlay still works (no absolute pixels)");
var LW = 1920, LH = 1080;
var lx = 348 * (LW / 474) - 15, ly = 30 * (LH / 212) - 15;
var land = node("btn_unknown", lx, ly, 30, 30);
check("landscape detection works",
  find(host([land], LW, LH), []).length === 1);

console.log("\n[7] an empty overlay yields nothing");
check("no candidate on a bare overlay", find(host([], W, H), []).length === 0);

console.log("\n[8] already-named nodes are not duplicated by the fallback");
var dup = node("btn_close", 1010, 30, 50, 50);
var pre = [{ node: dup, label: "关闭" }];
find(host([dup], W, H), pre);
check("existing candidate left alone", pre.length === 1);

console.log("\n" + PASSED + " passed, " + FAILED + " failed");
process.exit(FAILED ? 1 : 0);
