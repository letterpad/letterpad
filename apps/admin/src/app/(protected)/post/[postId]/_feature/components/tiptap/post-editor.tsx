"use client";

import { useState } from "react";

import { useIsPaidMember } from "@/hooks/useIsPaidMember";

import { FileExplorer } from "@/components/file-explorer";
import { useGetProModal } from "@/components/get-pro-modal-provider";

import Composer, { ComposerProps } from "./composer";
import LegacyEditor from "../tinymce/tinymce";
import { WordCount } from "../wordCount";
import { usePostContext } from "../../context";

export default function TiptapPostEditor({
  text,
  onChange,
}: Pick<ComposerProps, "text" | "onChange">) {
  const { fileExplorerOpen, onFileExplorerClose, onMediaBrowse } =
    usePostContext();
  const isPaidMember = useIsPaidMember();
  const { setIsOpen } = useGetProModal();
  const [unsupported, setUnsupported] = useState(false);
  const [images, setImages] = useState<ComposerProps["selectedImages"]>(null);

  if (unsupported)
    return (
      <>
        <p className="text-sm opacity-70">
          Opened in the classic editor to preserve this draft’s formatting.
        </p>
        <LegacyEditor text={text} onChange={onChange} />
        <WordCount />
      </>
    );

  return (
    <>
      <Composer
        strict
        text={text}
        onChange={onChange}
        onUnsupported={() => setUnsupported(true)}
        onMediaBrowse={onMediaBrowse}
        selectedImages={images}
        onImagesInserted={() => setImages(null)}
        onContentsUnavailable={isPaidMember ? undefined : () => setIsOpen(true)}
        onGenerate={async (prompt, signal) => {
          if (!isPaidMember) {
            setIsOpen(true);
            return "";
          }
          const response = await fetch("/api/generate", {
            method: "POST",
            signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ prompt, field: "post" }),
          });
          const payload = await response.json();
          if (!response.ok || payload.error) {
            throw new Error(
              payload.error?.message ??
                "The writing assistant could not finish."
            );
          }
          return payload.choices?.[0]?.message?.content?.trim() ?? "";
        }}
      />
      <FileExplorer
        multi
        isVisible={!!fileExplorerOpen}
        handleCancel={onFileExplorerClose}
        onInsert={(items) => {
          setImages(
            items.map(({ src, caption, width, height, download_location }) => ({
              src,
              alt: download_location ? "" : caption,
              credit: download_location ? caption : undefined,
              width,
              height,
            }))
          );
          onFileExplorerClose();
        }}
      />
    </>
  );
}
