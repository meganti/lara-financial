import Lara from "./lara";
import { localDay } from "../lib/domain";
import { headers, cookies } from "next/headers";
import { session } from "../lib/auth";
export default async function Page() {
  const host = (await headers()).get("host") || "";
  const demo =
    process.env.LARA_DEMO === "true" &&
    /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  if (!demo && !(await session((await cookies()).get("lara_session")?.value)))
    return (
      <main>
        <h1>Lara</h1>
        <p>Acesso privado</p>
        <a href="/auth/google">Entrar com Google</a>
      </main>
    );
  if (!demo)
    return (
      <main>
        <h1>Lara</h1>
        <p>
          Login verificado. Base privada em configuração. Nenhum dado de
          demonstração será carregado.
        </p>
      </main>
    );
  return <Lara today={localDay()} />;
}
