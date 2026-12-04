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
  const openPreview = () => {
    if (!previewUrl) return;
    track({
      eventAction: EventAction.Click,
      eventCategory: EventCategory.Settings,
      eventLabel: EventLabel.Preview,
    });
    window.open(previewUrl, "_blank", "noopener,noreferrer");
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
