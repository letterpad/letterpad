"use client";

import { useEffect, useState } from "react";

import { PostProvider } from "./_feature/context";
import { Feature } from "./_feature/feature";
import { TinyMceStyleChange } from "../../../tinymceThemeChange";

export function EditPost() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Query state and browser editors must start after the page hydrates.
  if (!mounted) return null;

  return (
    <PostProvider>
      <Feature />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <br />
      <TinyMceStyleChange />
    </PostProvider>
  );
}
