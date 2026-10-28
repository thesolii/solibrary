import { ImageResponse } from "next/og";
import AppIcon from "@/components/app-icon";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(<AppIcon />, { width: 512, height: 512 });
}
