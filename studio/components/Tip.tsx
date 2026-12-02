/** A small ⓘ that explains a number: shows on hover, or on tap on a phone. */
export default function Tip({ text }: { text: string }) {
  return (
    <span className="tip" tabIndex={0} role="button" aria-label={text}>
      i<span className="tipbox" role="tooltip">{text}</span>
    </span>
  );
}
