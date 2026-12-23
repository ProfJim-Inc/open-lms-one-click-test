/** Next runs this once, when a server starts. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { allowLongUploads } = await import('./app/_server/long-uploads');
    allowLongUploads();
  }
}
