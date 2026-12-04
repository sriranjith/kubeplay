export const practiceOpening = {
  title: 'Think of the cluster as a place to ask questions',
  text: 'You’ll run one small website named hello. Ask which cluster you’re connected to, tell it what to run, then check what actually changed. In each exercise, try the step and compare the example output with the result you expected.',
}

export const practiceNotes: Record<string, { title: string; text: string }> = {
  connect: {
    title: 'A working connection and permission are separate checks',
    text: 'A context selects a cluster and a user, and can supply a default namespace. A successful get nodes confirms that the API answered and allowed that particular read. If an apply is forbidden, check the namespace and whether your user can perform that operation. kubectl auth can-i can test a specific verb and resource.',
  },
  pods: {
    title: 'The STATUS column is a shortcut',
    text: 'kubectl can display a reason such as ContainerCreating or CrashLoopBackOff in STATUS even when the API field status.phase has a different value. Use describe to read the current and previous container states, events, and readiness conditions. That makes it easier to distinguish scheduling trouble, image download trouble, and a process that started but is unhealthy.',
  },
  deployments: {
    title: 'A rollout can finish while old Pods are still shutting down',
    text: 'Check the Deployment, ReplicaSets, and Pods to see which template is serving. A terminating old Pod can remain visible in a list or contribute older logs. The displayed Pod name prefixes help you distinguish versions. Finish by making a request through the same path clients use.',
  },
  networking: {
    title: 'An address in the backend list does not prove it can serve',
    text: 'An EndpointSlice can contain both ready and terminating endpoints. Counting addresses can make a Service look healthier than it is. Read the ready flag, confirm the target port, and send the request from the original client and namespace.',
  },
  storage: {
    title: 'A successful remount and a disaster recovery plan are different',
    text: 'The same claim keeps a file across Pod replacement in this exercise. A local-path volume can still depend on a particular node and disk. A node loss, a claim deletion, or an application writing corrupt data calls for separate recovery measures. The reclaim policy governs storage after claim deletion. Backup and restore cover recovering the data itself.',
  },
  reliability: {
    title: 'A rollback restores a template, while traffic proves the recovery',
    text: 'The undo command restores a retained Pod template. It cannot return data, restore a deleted external dependency, or guarantee a stored manifest matches the live Deployment. After the rollout, make the same request that users need and bring the source configuration back in sync before the next release.',
  },
}
