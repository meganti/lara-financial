import Lara from "./lara";
import { localDay } from "../lib/domain";
import { headers, cookies } from "next/headers";
import { broker } from "../lib/broker";
import { emptyBook } from "../lib/domain";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ auth?: string }>;
}) {
  const failed = (await searchParams).auth === "failed";
  const host = (await headers()).get("host") || "";
  const demo =
    process.env.LARA_DEMO === "true" &&
    /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
  const token = (await cookies()).get("lara_session")?.value;
  const data =
    !demo && token
      ? await broker({ action: "load", session: token }).catch(() => null)
      : null;
  if (!demo && data?.version === undefined)
    return (
      <main className="setup login">
        <h1 className="logo">
          lara<span>.</span>
        </h1>
        <p>
          {failed
            ? "Autorização não concluída. Verifique a conta e as permissões."
            : "Suas finanças em um só lugar."}
        </p>
        <a className="enter" href="/auth/google">
          Entrar com Google
        </a>
        <p>
          <a href="/connections/google">Autorizar leitura de Gmail e Drive</a>
        </p>
      </main>
    );
  return (
    <Lara
      today={localDay()}
      initial={demo ? undefined : data?.book || emptyBook()}
      version={data?.version}
      staged={data?.staged}
      services={data?.services}
      documents={data?.documents}
    />
  );
}
