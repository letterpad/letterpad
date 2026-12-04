import dynamic from "next/dynamic";
import { FC, Suspense } from "react";
import { TextBlockPlaceholder } from "ui/dist/index.mjs";

const TinyMceEditor = dynamic(() => import("./tinymce/tinymce"), {
  suspense: true,
});
const TiptapEditor = dynamic(() => import("./tiptap/post-editor"), {
  ssr: false,
  loading: () => <TextBlockPlaceholder />,
});

interface Props {
  text: string;
  onChange: (_html: string) => void;
  style?: string;
  loading?: boolean;
}
export const Editor: FC<Props> = ({
  text,
  onChange,
  style,
  loading = false,
}) => {
  if (loading)
    return (
      <div className="mt-4">
        <TextBlockPlaceholder />
      </div>
    );
  if (process.env.NEXT_PUBLIC_POST_EDITOR === "tiptap") {
    return <TiptapEditor text={text} onChange={onChange} />;
  }

  return (
    <Suspense
      fallback={
        <div className="mt-4">
          <TextBlockPlaceholder />
        </div>
      }
    >
      <TinyMceEditor text={text} onChange={onChange} style={style} />
    </Suspense>
  );
};
