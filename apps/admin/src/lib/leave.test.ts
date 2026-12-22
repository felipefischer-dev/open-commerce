import assert from "node:assert/strict";
import { test } from "node:test";
import { hasPendingWork, leaveQuestion } from "@/lib/leave";

const NOTHING = { edits: false, descriptions: false, uploading: false };

test("cada pendência, sozinha, segura a saída", () => {
  assert.equal(hasPendingWork(NOTHING), false);
  assert.equal(hasPendingWork({ ...NOTHING, edits: true }), true);
  assert.equal(hasPendingWork({ ...NOTHING, descriptions: true }), true);
  assert.equal(hasPendingWork({ ...NOTHING, uploading: true }), true);
});

test("a pergunta diz o que está pendente, tudo de uma vez", () => {
  const upload = leaveQuestion({ ...NOTHING, uploading: true });
  assert.equal(upload.title, "Sair durante o envio?");
  assert.match(upload.description, /^As fotos ainda estão sendo enviadas/);
  const all = leaveQuestion({
    edits: true,
    descriptions: true,
    uploading: true,
  });
  assert.equal(all.title, "Sair sem salvar?");
  assert.match(all.description, /alterações.*descrições.*enviadas/);
});

test("se tudo terminou com a pergunta aberta, ela diz isso", () => {
  assert.equal(leaveQuestion(NOTHING).description, "Agora está tudo salvo.");
});
