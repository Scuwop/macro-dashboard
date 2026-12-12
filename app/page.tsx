import { Dashboard } from "@/components/dashboard";
import { getDashboard } from "@/lib/load";

export default async function Page() {
  const model = await getDashboard();
  return <Dashboard model={model} />;
}
