import { panel, tile } from './fixtures'
import type { LessonContent } from './types'

const docs = 'https://kubernetes.io/docs/concepts/workloads/controllers/job/'
const cronDocs = 'https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/'
const cli = 'kubectl --context kind-kubeplay -n kubeplay-lab'
const schedule = (policy: string) => panel('CronJob hello-check', tile('Schedule', 'Every 5 minutes · Etc/UTC'), tile('Concurrency policy', policy))

export const jobs: LessonContent = {
  title: 'Jobs & CronJobs',
  icon: 'clock',
  heading: 'Run a task.',
  emphasis: 'Finish it.',
  intro: 'Run a one-time check against the hello Service, decide what happens when it fails, and schedule it without accidentally overlapping runs.',
  minutes: 15,
  level: 'Intermediate',
  basics: {
    title: 'Work that has an end',
    terms: [
      { title: 'Job', icon: 'check', description: 'Runs Pods to successful completion. Use it for tasks such as a deployment smoke test, a batch import, or a report.' },
      { title: 'Retry policy', icon: 'refresh', description: 'Job settings bound retries and time spent. The Pod’s restartPolicy also determines whether failure is retried inside a Pod or with another Pod.' },
      { title: 'CronJob', icon: 'clock', description: 'Creates Jobs on a schedule. The Job template defines what each run does, and the concurrency policy handles overlapping runs of that CronJob.' },
    ],
    connection: 'The hello Deployment should keep serving. A check against hello should exit and record its outcome, which is what a Job is designed to do.',
  },
  lab: {
    title: 'The batch-work lab',
    prompt: 'Run a smoke test, choose what to do after a failure, and advance a simulated schedule.',
    diagram: 'Jobs and task attempts',
    experiments: [
      {
        title: 'Run a smoke test',
        frames: {
          start: {
            title: 'Check hello once after a release',
            explanation: 'The hello Service is ready. A smoke test sends one HTTP request and exits with success if hello responds. Choose what should manage that one-time check.',
            output: 'hello Service Ready · no smoke-test workload',
            panels: [panel('Web app', tile('Deployment hello', 'Serving traffic', 'healthy')), panel('Check', tile('Smoke test', 'Waiting to run'))],
            actions: [{ label: 'Create a Job', to: 'run' }, { label: 'Try a Deployment', to: 'deployment' }],
          },
          deployment: {
            title: 'A Deployment would keep bringing the check back',
            explanation: 'A Deployment Pod uses restartPolicy: Always. An ordinary successful exit does not complete a Deployment. Use a Job to count a successful completion and stop creating more work.',
            output: 'Container exit 0 · Deployment still wants a running replica',
            panels: [panel('Check', tile('Deployment', 'Process exits and is restarted', 'notice'))],
            actions: [{ label: 'Use a Job instead', to: 'run' }],
          },
          run: {
            title: 'The Job creates the check Pod',
            explanation: 'The Job asks for one successful completion. It creates a Pod whose process requests http://hello/ inside the namespace. Wait for the Job, then read the result.',
            command: `${cli} create job hello-smoke --image=docker.io/library/busybox:1.36.1 -- wget -qO- http://hello/`,
            output: 'Job hello-smoke · active: 1 · succeeded: 0',
            panels: [panel('Smoke test', tile('Job hello-smoke', '0/1 completions', 'notice'), tile('Attempt', 'Sending HTTP request', 'notice'))],
            actions: [{ label: 'Let the request succeed', to: 'complete' }],
          },
          complete: {
            title: 'One success completes the Job',
            explanation: 'The process printed the greeting and exited successfully. Kubernetes records completion. The finished Pod remains available for inspection until the Job or its Pods are cleaned up.',
            command: `${cli} wait --for=condition=complete job/hello-smoke --timeout=60s
${cli} logs job/hello-smoke`,
            output: 'Job complete · Hello from v2',
            panels: [panel('Smoke test', tile('Job hello-smoke', 'Complete · 1/1', 'healthy'), tile('Pod', 'Succeeded · exit 0', 'healthy'))],
          },
        },
      },
      {
        title: 'Retry or fail',
        frames: {
          start: {
            title: 'The first attempt hit a temporary outage',
            explanation: 'The check uses restartPolicy: Never and backoffLimit: 1. The first Pod exited with code 1. Kubernetes can back off and create another Pod. Choose what happens before the next attempt.',
            output: 'Job active · 1 failed Pod · waiting to retry',
            panels: [panel('Retry budget', tile('Job hello-smoke', 'backoffLimit: 1', 'notice'), tile('Attempt 1', 'Failed · exit 1', 'blocked'))],
            actions: [{ label: 'Restore hello before the retry', to: 'succeeds' }, { label: 'Keep hello unavailable', to: 'exhausted' }],
          },
          succeeds: {
            title: 'A new Pod completed the check',
            explanation: 'The Job replaced the failed attempt with another Pod. hello recovered, so the retry exited successfully and the Job completed. Make tasks safe to repeat because Kubernetes can start more than one attempt.',
            command: `${cli} get pods -l job-name=hello-smoke
${cli} describe job hello-smoke`,
            output: 'Attempt 1 Failed · attempt 2 Succeeded · Job Complete',
            panels: [panel('Attempts', tile('Attempt 1', 'Failed · exit 1', 'blocked'), tile('Attempt 2', 'Succeeded · exit 0', 'healthy')), panel('Job', tile('hello-smoke', 'Complete', 'healthy'))],
          },
          exhausted: {
            title: 'The Job has exhausted its retry budget',
            explanation: 'The retry failed as well. The Job records failure instead of repeating forever. Inspect the failed Pods and their logs, correct the underlying issue, and create a fresh run when ready.',
            command: `${cli} describe job hello-smoke
${cli} get pods -l job-name=hello-smoke`,
            output: 'Attempt 1 Failed · attempt 2 Failed · Job Failed (BackoffLimitExceeded)',
            panels: [panel('Attempts', tile('Attempt 1', 'Failed · exit 1', 'blocked'), tile('Attempt 2', 'Failed · exit 1', 'blocked')), panel('Job', tile('hello-smoke', 'Failed · retry budget exhausted', 'blocked'))],
          },
        },
      },
      {
        title: 'Choose an overlap policy',
        frames: {
          start: {
            title: 'The previous check is still running at 12:05',
            explanation: 'A CronJob starts a scheduled check every five minutes. The 12:00 run is still active. Pick the rule you would use when the next scheduled time arrives.',
            output: '12:00 Job active · 12:05 schedule due',
            panels: [schedule('Choose a policy'), panel('Timeline', tile('12:00 run', 'Still active', 'notice'), tile('12:05 run', 'Schedule due'))],
            actions: [{ label: 'Forbid overlap', to: 'forbid' }, { label: 'Allow overlap', to: 'allow' }, { label: 'Replace the old Job', to: 'replace' }],
          },
          forbid: {
            title: 'The active run keeps going',
            explanation: 'Forbid skips starting at this scheduled instant while the same CronJob has an active Job. A missed schedule may still be considered later, subject to the scheduling deadline. A manually created Job is outside this policy.',
            output: '12:00 active · 12:05 missed at its scheduled time',
            panels: [schedule('Forbid'), panel('Timeline', tile('12:00 run', 'Still active', 'notice'), tile('12:05 run', 'Skipped while previous run is active'))],
          },
          allow: {
            title: 'Two Jobs can run at once',
            explanation: 'Allow permits both scheduled Jobs to be active. That can work for independent checks. Jobs that write the same report or change the same records need an overlap strategy.',
            output: '12:00 active · 12:05 started',
            panels: [schedule('Allow'), panel('Timeline', tile('12:00 run', 'Still active', 'notice'), tile('12:05 run', 'New Job active', 'notice'))],
          },
          replace: {
            title: 'The controller replaces the old run',
            explanation: 'Replace removes the old Job for this schedule and starts the new one. The task must tolerate cancellation. Treat cleanup and side effects explicitly rather than assuming this is an exactly-once execution mechanism.',
            output: '12:00 Job being removed · 12:05 started',
            panels: [schedule('Replace'), panel('Timeline', tile('12:00 run', 'Being terminated', 'blocked'), tile('12:05 run', 'New Job active', 'notice'))],
          },
        },
      },
    ],
  },
  recap: {
    title: 'Run batch tasks you can operate',
    takeaways: [
      { title: 'Check completion', description: 'Look at Job conditions and Pod exit codes. Read the logs for the particular attempt when there are retries.' },
      { title: 'Cap retry cost', description: 'Use backoffLimit and activeDeadlineSeconds where appropriate. Make reruns safe so that duplicate attempts do not duplicate important side effects.' },
      { title: 'Make schedules explicit', description: 'Specify a time zone, decide what overlap means, and set history limits or TTL cleanup after deciding how long results should remain available.' },
    ],
    details: [
      { title: 'Schedule the same hello smoke test', description: 'Apply this example after the guided hello Service exists. This checks internal connectivity every five minutes and asks Kubernetes to avoid overlapping Jobs from this CronJob.', code: `apiVersion: batch/v1
kind: CronJob
metadata:
  name: hello-check
  namespace: kubeplay-lab
spec:
  schedule: "*/5 * * * *"
  timeZone: Etc/UTC
  concurrencyPolicy: Forbid
  jobTemplate:
    spec:
      backoffLimit: 1
      template:
        spec:
          restartPolicy: Never
          containers:
            - name: check
              image: docker.io/library/busybox:1.36.1
              command: ["wget", "-qO-", "http://hello/"]`, source: { title: 'Kubernetes CronJobs', href: cronDocs } },
      { title: 'Trigger a manual run and read logs', description: 'Kubernetes can create an immediate Job from the CronJob template. This is a separate Job, so check for existing runs before testing anything with side effects.', code: `${cli} create job hello-check-manual --from=cronjob/hello-check
${cli} wait --for=condition=complete job/hello-check-manual --timeout=60s
${cli} logs job/hello-check-manual`, source: { title: 'kubectl create job', href: 'https://kubernetes.io/docs/reference/kubectl/generated/kubectl_create/kubectl_create_job/' } },
    ],
  },
  questions: [
    { prompt: 'What should run one HTTP check and finish?', choices: ['Deployment', 'Job', 'Service'], correct: 1, explanation: 'A Job counts successful task completions and stops creating work when it meets that goal.' },
    { prompt: 'The Job used restartPolicy: Never and one successful retry. What happens to its final state?', choices: ['It can be Complete', 'It must be Failed forever', 'It remains Active until a rollout'], correct: 0, explanation: 'A successful retry satisfies the completion goal unless the Job has already failed or exceeded another configured limit.' },
    { prompt: 'Which policy skips a scheduled run while the same CronJob has an active Job?', choices: ['Allow', 'Replace', 'Forbid'], correct: 2, explanation: 'Forbid avoids starting an overlapping run of that CronJob. Replace would remove the previous Job and start a new one.' },
    { prompt: 'Why should important batch work tolerate duplicate attempts?', choices: ['Jobs make all writes idempotent', 'Retries and scheduling can start the work again', 'A Job can never fail'], correct: 1, explanation: 'Kubernetes can retry or occasionally start duplicate work. The app must avoid repeating harmful side effects.' },
  ],
  quizSubtitle: 'Choose the right controller, retry behavior, and schedule policy.',
  docs,
  docsLabel: 'Kubernetes Jobs',
  note: 'The timeline compresses real retry backoff and controller timing. The exact number of visible Pods and the schedule times can vary.',
}
