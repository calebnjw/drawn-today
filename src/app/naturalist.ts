import localFont from "next/font/local";

export const handwriting = localFont({
  src: "./fonts/Naturalist-Regular.woff2",
  weight: "400",
  variable: "--font-annotation",
});

export const handwritingCredit = {
  name: "Naturalist",
  href: "https://typeheist.co/font/naturalist/",
  author: "Laura Eddy (Typeheist)",
};
