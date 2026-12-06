"use client";

import type { NodeViewProps } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper } from "@tiptap/react";

import { codeBlockLanguages } from "./code-block-languages";

export default function CodeBlockView({
  node,
  updateAttributes,
  selected,
}: NodeViewProps) {
  const language = node.attrs.language ?? "plaintext";
  const known = codeBlockLanguages.some(([value]) => value === language);

  return (
    <NodeViewWrapper
      className="lp-code-block"
      data-selected={selected || undefined}
    >
      <div className="lp-code-toolbar" contentEditable={false}>
        <label>
          Language
          <select
            aria-label="Code block language"
            value={language}
            onChange={(event) =>
              updateAttributes({ language: event.target.value })
            }
          >
            {!known && <option value={language}>{language} (existing)</option>}
            {codeBlockLanguages.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <pre className={`language-${language}`}>
        <NodeViewContent className="lp-code-content" />
      </pre>
    </NodeViewWrapper>
  );
}
