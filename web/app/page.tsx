import { Suspense } from "react";
import Dashboard from "@/components/Dashboard";

export default function Page() {
  // Dashboard reads ?session= from the URL, so it renders in the browser.
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
