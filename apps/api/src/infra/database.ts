import mongoose from "mongoose";

export async function connectDatabase(uri: string): Promise<void> {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  } catch (error) {
    // O erro do driver traz a topologia inteira; só a mensagem ajuda quem instala.
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Não foi possível conectar ao MongoDB. Confira MONGODB_URI e se o banco está no ar. (${reason})`,
    );
  }
}
