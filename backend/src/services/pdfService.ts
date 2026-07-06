/**
 * docx → pdf conversion via a Gotenberg service (LibreOffice route), run as
 * a separate container/service — not bundled into this backend. Configure
 * its URL via GOTENBERG_URL; defaults to the standard local docker-compose
 * hostname for dev.
 */
const GOTENBERG_URL = process.env.GOTENBERG_URL ?? "http://localhost:3002";

export async function convertDocxToPdf(docxBuffer: Buffer, fileName: string): Promise<Buffer> {
  const form = new FormData();
  const blob = new Blob([docxBuffer], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  form.append("files", blob, fileName);

  let res: Response;
  try {
    res = await fetch(`${GOTENBERG_URL}/forms/libreoffice/convert`, {
      method: "POST",
      body: form,
    });
  } catch (err) {
    throw new Error(
      `Не удалось подключиться к сервису PDF-конвертации (${GOTENBERG_URL}): ${String(err)}`
    );
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Сервис PDF-конвертации вернул ошибку ${res.status}: ${text}`);
  }

  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
