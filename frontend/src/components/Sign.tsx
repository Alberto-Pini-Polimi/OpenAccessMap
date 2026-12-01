import sprite from "../assets/signs/pictograms.svg?raw";
import type { Sign as SignSpec, Pictogram } from "../features/signs/registry";

/** Lo sprite dei pittogrammi, inserito una volta nella pagina. */
export function SignSprite() {
  return <div hidden dangerouslySetInnerHTML={{ __html: sprite }} />;
}

/** Segnale (forma + pittogramma). Decorativo: il nome sta nel testo accanto. */
export function Sign({ sign, size = 32 }: { sign: SignSpec; size?: number }) {
  const ob = sign.container === "c-obstacle";
  // ostacolo: pannello con bordo rosso, scena 32x24 centrata (chi passa e cosa lo ferma)
  const box = ob ? { x: 8, y: 12, w: 32, h: 24, vb: "0 0 32 24" } : { x: 10, y: 10, w: 28, h: 28, vb: "0 0 24 24" };
  return (
    <svg className="sign" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <use href={`#${sign.container}`} />
      {sign.pictogram && (
        <svg x={box.x} y={box.y} width={box.w} height={box.h} viewBox={box.vb} style={{ color: ob ? "var(--sign-obstacle-pictogram)" : "var(--sign-pictogram)" }}>
          <use href={`#${sign.pictogram}`} />
        </svg>
      )}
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
