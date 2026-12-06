const katex = require("katex");
const { parseFragment } = require("parse5");

function renderEmptyLatexNodes(fragment) {
  for (const node of fragment.childNodes) {
    if (
      node.nodeName !== "p" ||
      node.childNodes.length !== 0 ||
      !node.attrs.some(
        ({ name, value }) =>
          name === "class" && value.split(/\s+/).includes("letterpad-katex")
      )
    ) {
      continue;
    }
    const latex = node.attrs.find(({ name }) => name === "data-latex")?.value;
    if (latex === undefined) continue;
    const rendered = katex.renderToString(latex, {
      output: "html",
      throwOnError: false,
      trust: false,
    });
    node.childNodes = parseFragment(rendered).childNodes;
  }
  return fragment;
}

module.exports = { renderEmptyLatexNodes };
