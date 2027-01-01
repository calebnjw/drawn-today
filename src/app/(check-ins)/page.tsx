import { shareMetadata } from "@/server/share";
import Sketchbook from "@/components/sketchbook";
import Today from "@/components/today";

export function generateMetadata() {
  return shareMetadata();
}

export default function Page() {
  return (
    <Sketchbook>
      <Today />
    </Sketchbook>
  );
}
