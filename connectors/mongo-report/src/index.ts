import { MongoClient } from "mongodb";
import {
  columnNames,
  validIdentifier,
  Fault,
  type ReportSource,
} from "@ai-hq/core";
export const mongoReport: ReportSource = {
  id: "mongo-report",
  capability: "report",
  fields: [
    {
      key: "uri",
      label: "MongoDB connection URI",
      type: "password",
      required: true,
    },
    { key: "database", label: "Database", type: "text", required: true },
    {
      key: "collection",
      label: "Reporting collection or view",
      type: "text",
      required: true,
    },
    {
      key: "columns",
      label: "Allowed fields (comma-separated)",
      type: "text",
      required: true,
    },
  ],
  validate(c) {
    const u = new URL(c.uri);
    if (
      !["mongodb:", "mongodb+srv:"].includes(u.protocol) ||
      !u.hostname ||
      u.hash ||
      [...u.searchParams.keys()].some(
        (k) => !["authSource", "replicaSet", "tls"].includes(k),
      ) ||
      !validIdentifier(c.database) ||
      !validIdentifier(c.collection)
    )
      throw new Fault("invalid_configuration");
    columnNames(c.columns);
  },
  async read(c, signal) {
    const client = new MongoClient(c.uri, {
      serverSelectionTimeoutMS: 5000,
      timeoutMS: 10000,
      maxPoolSize: 1,
    });
    try {
      const projection = {
        _id: 0,
        ...Object.fromEntries(columnNames(c.columns).map((k) => [k, 1])),
      };
      return await client
        .db(c.database)
        .collection(c.collection)
        .aggregate(
          [
            { $limit: 50 },
            { $project: projection },
            { $match: { $expr: { $lte: [{ $bsonSize: "$$ROOT" }, 8192] } } },
          ],
          { maxTimeMS: 8000, signal },
        )
        .toArray();
    } finally {
      await client.close();
    }
  },
};
