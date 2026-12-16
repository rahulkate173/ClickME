export const env = {
  PORT: Number(process.env.PORT ?? 3000),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY ?? '',
  GROK_API_KEY: process.env.GROK_API_KEY ?? '',
  ASSEMBLYAI_API_KEY: process.env.ASSEMBLYAI_API_KEY ?? '',
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY ?? '',
};
