# Kafkaplay

A Kafka learning companion inspired by Kubeplay. Explore seven lessons with step-through simulations and knowledge checks, then follow the guided local quickstart. Lesson progress is stored in the browser.

## Run locally

```sh
cd kafkaplay
npm install
npm run dev
```

The local practice uses Docker, Java 17 or later, and the Kafka command-line tools from the extracted Apache Kafka distribution. It follows the [Apache Kafka quickstart](https://kafka.apache.org/quickstart/). Run the `bin/` commands from the extracted Kafka directory. The in-browser labs are illustrations and do not connect to a Kafka cluster.

Content references: [Apache Kafka introduction](https://kafka.apache.org/intro/) and [Apache Kafka documentation](https://kafka.apache.org/documentation/).
