import { readFileSync } from "node:fs";
import { join } from "node:path";

export default function AppIcon() {
  const image = readFileSync(join(process.cwd(), "public", "book library.png"));

  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f8f6f0" }}>
      <img
        src={`data:image/png;base64,${image.toString("base64")}`}
        alt="Solibrary bookshelf"
        width="80%"
        height="80%"
        style={{ objectFit: "contain" }}
      />
    </div>
  );
}
