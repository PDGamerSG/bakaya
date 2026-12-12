/** A4 print rules for document pages: white page, no app chrome padding. */
export function PrintStyles() {
  return (
    <style>{`
      @media print {
        @page { size: A4; margin: 14mm 14mm 16mm; }
        html, body { background: #fff !important; }
        main { padding: 0 !important; max-width: none !important; }
        [data-sonner-toaster] { display: none !important; }
        a { color: inherit; text-decoration: none; }
      }
    `}</style>
  );
}
