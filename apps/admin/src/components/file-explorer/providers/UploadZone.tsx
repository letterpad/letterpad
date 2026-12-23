import classNames from "classnames";
import { FC, useRef, useState } from "react";
import { AiOutlineCloudUpload } from "react-icons/ai";
import { BiLoaderCircle } from "react-icons/bi";
import { type Crop } from "react-image-crop";

import "react-image-crop/dist/ReactCrop.css";

import {
  isImageFile,
  mapFileListToArray,
  resizeImageClient,
  uploadFile,
} from "@/shared/utils";
import { EventAction, EventCategory, EventLabel, track } from "@/track";

import { CropModal } from "../cropModal";
import { DropZone } from "../../upload";

interface Props {
  showUnsplash: () => void;
  onInsert: (images: any) => void;
  selectedUrls: any;
  showLocalMedia: () => void;
}
export const UploadZone: FC<Props> = ({
  showUnsplash,
  onInsert,
  selectedUrls,
  showLocalMedia,
}) => {
  const [uploading, setUploading] = useState(false);
  const [showCropModal, setShowCropModal] = useState(false);
  const [tempFiles, setTempFiles] = useState<File[] | null>(null);
  const [isDropActive, setIsDropActive] = useState(false);
  const [crop, setCrop] = useState<Crop>();
  const cropImageRef = useRef<HTMLImageElement>(null);
  const onDragStateChange = (isDragActive) => {
    setIsDropActive(isDragActive);
  };

  const uploadImage = async (files: File[]) => {
    setUploading(true);
    let data = new FormData();
    const fileWithCorrectSizePromise = files.map((file) => {
      if (file.type === "image/png" || file.type === "image/jpg") {
        if (file.size < 4500000) {
          return file;
        } else {
          return resizeImageClient({ file, maxSize: 4.5 });
        }
      }
      return file;
    });

    const fileWithCorrectSize = await Promise.all(fileWithCorrectSizePromise);
    const alertFileSize = fileWithCorrectSize.filter(
      (file) => file.size > 45000000,
    );

    fileWithCorrectSize.forEach((file) => {
      data.append("file", file);
    });

    if (alertFileSize.length > 0) {
      alert("File size should be less than 10MB");
      return;
    }

    const result = await uploadFile({
      files: fileWithCorrectSize as any,
      type: "cover_image",
    });
    setUploading(false);
    const failed = result.filter((r) => r.error);
    if (failed.length > 0) {
      alert(failed.map((r) => r.error).join("\n"));
      if (failed.length === result.length) return;
    }
    const urls = { ...selectedUrls };
    result.forEach((r: any) => {
      if (r.error) return;
      const {
        src,
        size: { width, height },
      } = r;
      urls[`${src}`] = { src, width, height, caption: "" };
    });
    onInsert(Object.values(urls));
  };

  const handleFiles = (files: File[]) => {
    if (!files.every(isImageFile)) {
      alert("Only images can be uploaded.");
      return;
    }
    setTempFiles(files);
    setShowCropModal(true);
  };

  const saveCroppedImage = async () => {
    setUploading(true);
    if (!crop) {
      if (tempFiles) return uploadImage([...tempFiles]);
    }
    track({
      eventAction: EventAction.Click,
      eventCategory: EventCategory.Media,
      eventLabel: EventLabel.CropImage,
    });
    if (crop && cropImageRef.current) {
      const file = getFileFromCrop({
        crop: crop,
        image: cropImageRef.current,
        fileName: tempFiles?.[0].name || "",
      });
      if (file) await uploadImage([file]);
    }
    setUploading(false);
  };

  return (
    <>
      <DropZone
        onDragStateChange={onDragStateChange}
        onFilesDrop={handleFiles}
        className={classNames("relative border-2", {
          "rounded-md  border-green-500": isDropActive,
          "border-transparent": !isDropActive,
        })}
      >
        <div className="flex items-center justify-center w-full relative">
          <label
            htmlFor="dropzone-file"
            className="flex flex-col items-center justify-center w-full h-64 border-2 border-gray-300 border-dashed rounded-lg cursor-pointer bg-gray-50 dark:hover:bg-bray-800 dark:bg-gray-700 hover:bg-gray-100 dark:border-gray-600 dark:hover:border-gray-500 dark:hover:bg-gray-800"
          >
            {uploading && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <BiLoaderCircle className="animate-spin" size={24} />
              </div>
            )}

            {!uploading && (
              <>
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <AiOutlineCloudUpload size={32} />
                  <p className="mb-2 text-sm text-gray-500 dark:text-gray-400">
                    <span className="font-semibold">Click to upload</span> or
                    drag and drop
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    SVG, PNG, JPG or GIF (MAX. 10mb)
                  </p>
                </div>
                <input
                  id="dropzone-file"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    e.target.files &&
                      handleFiles(mapFileListToArray(e.target.files));
                  }}
                />
              </>
            )}
          </label>
          {!uploading && (
            <div className="absolute bottom-12 left-1/2 flex w-max max-w-full -translate-x-1/2 items-center gap-2 text-sm">
              Use
              <button
                type="button"
                onClick={showUnsplash}
                className="text-blue-500"
              >
                Unsplash
              </button>
              or browse
              <button
                type="button"
                onClick={showLocalMedia}
                className="text-blue-500"
              >
                local media
              </button>
            </div>
          )}
        </div>
      </DropZone>
      <CropModal
        showCropModal={showCropModal}
        crop={crop}
        setCrop={setCrop}
        saveCroppedImage={saveCroppedImage}
        setShowCropModal={setShowCropModal}
        tempFiles={tempFiles}
        uploading={uploading}
        imageRef={cropImageRef}
      />
    </>
  );
};

// helper function to get the cropped image as a file
interface CropProps {
  crop: Crop;
  image: HTMLImageElement;
  fileName: string;
}
function getFileFromCrop({ crop, image, fileName }: CropProps) {
  // create a canvas element to draw the cropped image
  const canvas = document.createElement("canvas");

  // draw the image on the canvas
  if (image) {
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    const ctx = canvas.getContext("2d");
    const pixelRatio = window.devicePixelRatio;
    canvas.width = crop.width * pixelRatio * scaleX;
    canvas.height = crop.height * pixelRatio * scaleY;

    if (ctx) {
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      ctx.imageSmoothingQuality = "high";

      ctx.drawImage(
        image,
        crop.x * scaleX,
        crop.y * scaleY,
        crop.width * scaleX,
        crop.height * scaleY,
        0,
        0,
        crop.width * scaleX,
        crop.height * scaleY,
      );
    }

    const base64Image = canvas.toDataURL("image/png"); // can be changed to jpeg/jpg etc

    if (base64Image) {
      // @ts-ignore
      const fileType = base64Image.split(";")[0].split(":")[1];

      const buffer = Buffer.from(
        base64Image.replace(/^data:image\/\w+;base64,/, ""),
        "base64",
      );
      const file = new File([buffer], fileName, { type: fileType });
      return file;
    }
  }
}
