import { Converter } from "@/components/converter/converter";
import { createClient } from "@/lib/server";

export default async function Home() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  return <Converter signedIn={Boolean(data?.claims)} />;
}
