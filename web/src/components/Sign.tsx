import sprite from "../signs/pittogrammi.svg?raw";
import type { Sign as SignSpec, Pictogram } from "../signs/registry";

/** Lo sprite dei pittogrammi, inserito una volta nella pagina. */
export function SignSprite() {
  return <div hidden dangerouslySetInnerHTML={{ __html: sprite }} />;
}

/** Segnale (forma + pittogramma). Decorativo: il nome sta nel testo accanto. */
export function Sign({ sign, size = 32 }: { sign: SignSpec; size?: number }) {
  const ob = sign.container === "c-obstacle";
  return (
    <svg className="sign" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <use href={`#${sign.container}`} />
      {sign.pictogram && (
        <svg
          x={ob ? 13 : 10}
          y={ob ? 19.5 : 10}
          width={ob ? 22 : 28}
          height={ob ? 22 : 28}
          viewBox="0 0 24 24"
          style={{ color: ob ? "var(--sign-obstacle-pictogram)" : "var(--sign-pictogram)" }}
        >
          <use href={`#${sign.pictogram}`} />
        </svg>
      )}
      {/* ostacolo: bollino rosso di divieto, "qui non si passa" */}
      {ob && sign.pictogram && <use href="#x-blocked" />}
    </svg>
  );
}

export function Pict({ id, size = 20 }: { id: Pictogram; size?: number }) {
  return (
    <svg className="pict" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#${id}`} />
    </svg>
  );
}
