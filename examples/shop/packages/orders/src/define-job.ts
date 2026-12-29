export type Job = { name: string; run: () => Promise<void> };

export function defineJob(job: Job): Job {
  return job;
}
