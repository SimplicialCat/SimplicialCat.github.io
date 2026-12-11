'use strict';

/* 拉丁文用 Computer Modern 渲染, 与 LaTeX 默认字体一致。
   古典拉丁语只有 23 个字母, 没有 J、U、W; 遇到 U 时按 V 写。 */

function glyphSVG(ch) {
  return '<span class="ch">' + ch + '</span>';
}

function wordSVG(text) {
  return '<span class="word-text">' + text + '</span>';
}
