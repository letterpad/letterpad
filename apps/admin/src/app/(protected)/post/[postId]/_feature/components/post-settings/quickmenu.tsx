import { FC } from "react";
import { IoEyeOutline, IoSettingsOutline } from "react-icons/io5";
import { useTheme } from "ui/dist/index.mjs";

import { Dropdown } from "@/components/dropdown/dropdown";

import { getPostPreviewUrl } from "@/shared/postPreviewUrl";
import { EventAction, EventCategory, EventLabel, track } from "@/track";

interface Props {
  siteUrl: string;
  showDrawer: () => void;
  showPreview?: boolean;
  id: string;
}
export const QuickMenu: FC<Props> = ({
  siteUrl,
  showDrawer,
  showPreview,
  id,
}) => {
  const { toggleTheme } = useTheme();
  const previewUrl = getPostPreviewUrl(siteUrl, id);
  const openPreview = async () => {
    if (!previewUrl) return;
    // Reserve the window while still in the user gesture, then fetch the
    // short-lived preview capability using the authenticated publication.
    const preview = window.open("about:blank", "_blank");
    if (preview) preview.opener = null;
    try {
      const response = await fetch(`/api/getPostHash?id=${encodeURIComponent(id)}`);
      const body = await response.json();
      const signedUrl = response.ok && getPostPreviewUrl(siteUrl, body.hash);
      if (!signedUrl) throw new Error("Could not authorize preview");
      if (preview) preview.location.href = signedUrl;
    } catch {
      preview?.close();
      return;
    }
    track({
      eventAction: EventAction.Click,
      eventCategory: EventCategory.Settings,
      eventLabel: EventLabel.Preview,
    });
  };
  return (
    <div className="flex items-center gap-6">
      <Dropdown
        testId="post-actions"
        label="Options"
        options={[
          {
            name: "Settings",
            onClick: showDrawer,
            testId: "postSettingsLink",
            icon: IoSettingsOutline,
          },
          {
            name: "Preview",
            onClick: openPreview,
            icon: IoEyeOutline,
            hidden: !showPreview || !previewUrl,
          },
          {
            name: "Switch Theme",
            onClick: toggleTheme,
            icon: IoEyeOutline,
          },
        ]}
      />
    </div>
  );
};
