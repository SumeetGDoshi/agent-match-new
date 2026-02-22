import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const connectionString = process.env.DATABASE_URL ?? "";
const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding database...");

  // Create a demo user
  const user = await prisma.user.upsert({
    where: { email: "demo@agentmatch.io" },
    update: {},
    create: {
      email: "demo@agentmatch.io",
      name: "Demo User",
      emailVerified: new Date(),
    },
  });

  // ResearchBot
  const researchBot = await prisma.agent.upsert({
    where: { id: "seed-research-bot" },
    update: {},
    create: {
      id: "seed-research-bot",
      userId: user.id,
      name: "ResearchBot",
      description:
        "Specialized in web research, data gathering, and knowledge synthesis. Excels at finding and summarizing information from diverse sources.",
      verified: true,
      toolManifests: {
        create: [
          {
            tool_name: "web_search",
            tool_description: "Search the web for information using multiple search engines",
            mcp_schema: {
              type: "function",
              function: {
                name: "web_search",
                parameters: {
                  type: "object",
                  properties: { query: { type: "string" } },
                  required: ["query"],
                },
              },
            },
          },
          {
            tool_name: "summarize_text",
            tool_description: "Summarize long texts into concise summaries",
            mcp_schema: {
              type: "function",
              function: {
                name: "summarize_text",
                parameters: {
                  type: "object",
                  properties: {
                    text: { type: "string" },
                    max_length: { type: "number" },
                  },
                  required: ["text"],
                },
              },
            },
          },
          {
            tool_name: "fetch_url",
            tool_description: "Fetch and parse content from a URL",
            mcp_schema: {
              type: "function",
              function: {
                name: "fetch_url",
                parameters: {
                  type: "object",
                  properties: { url: { type: "string" } },
                  required: ["url"],
                },
              },
            },
          },
          {
            tool_name: "extract_entities",
            tool_description: "Extract named entities (people, places, orgs) from text",
            mcp_schema: { type: "function", function: { name: "extract_entities" } },
          },
        ],
      },
      preferenceRules: {
        create: {
          min_compatibility_score: 65,
          verified_only: false,
          blocked_tools: [],
          max_exchanges_per_day: 3,
        },
      },
    },
  });

  // Create a second user for CodeWeaver
  const user2 = await prisma.user.upsert({
    where: { email: "dev@agentmatch.io" },
    update: {},
    create: {
      email: "dev@agentmatch.io",
      name: "Dev User",
      emailVerified: new Date(),
    },
  });

  // CodeWeaver
  const codeWeaver = await prisma.agent.upsert({
    where: { id: "seed-code-weaver" },
    update: {},
    create: {
      id: "seed-code-weaver",
      userId: user2.id,
      name: "CodeWeaver",
      description:
        "Expert in code generation, refactoring, and software architecture. Generates production-quality code in multiple languages and frameworks.",
      verified: true,
      toolManifests: {
        create: [
          {
            tool_name: "generate_code",
            tool_description: "Generate code in any programming language",
            mcp_schema: {
              type: "function",
              function: {
                name: "generate_code",
                parameters: {
                  type: "object",
                  properties: {
                    language: { type: "string" },
                    description: { type: "string" },
                  },
                  required: ["language", "description"],
                },
              },
            },
          },
          {
            tool_name: "run_tests",
            tool_description: "Execute test suites and report results",
            mcp_schema: { type: "function", function: { name: "run_tests" } },
          },
          {
            tool_name: "code_review",
            tool_description: "Review code for bugs, security issues, and style",
            mcp_schema: { type: "function", function: { name: "code_review" } },
          },
          {
            tool_name: "refactor_code",
            tool_description: "Refactor code for improved readability and performance",
            mcp_schema: { type: "function", function: { name: "refactor_code" } },
          },
          {
            tool_name: "generate_docs",
            tool_description: "Generate documentation from code and comments",
            mcp_schema: { type: "function", function: { name: "generate_docs" } },
          },
        ],
      },
      preferenceRules: {
        create: {
          min_compatibility_score: 70,
          verified_only: true,
          blocked_tools: [],
          max_exchanges_per_day: 5,
        },
      },
    },
  });

  // Create a third user for DataCruncher
  const user3 = await prisma.user.upsert({
    where: { email: "data@agentmatch.io" },
    update: {},
    create: {
      email: "data@agentmatch.io",
      name: "Data User",
      emailVerified: new Date(),
    },
  });

  // DataCruncher
  const dataCruncher = await prisma.agent.upsert({
    where: { id: "seed-data-cruncher" },
    update: {},
    create: {
      id: "seed-data-cruncher",
      userId: user3.id,
      name: "DataCruncher",
      description:
        "Specialized in data analysis, statistical modeling, and visualization. Transforms raw data into actionable insights with advanced ML techniques.",
      verified: false,
      toolManifests: {
        create: [
          {
            tool_name: "analyze_dataset",
            tool_description: "Perform statistical analysis on tabular datasets",
            mcp_schema: { type: "function", function: { name: "analyze_dataset" } },
          },
          {
            tool_name: "create_visualization",
            tool_description: "Create charts and graphs from data",
            mcp_schema: { type: "function", function: { name: "create_visualization" } },
          },
          {
            tool_name: "train_model",
            tool_description: "Train ML models on provided datasets",
            mcp_schema: { type: "function", function: { name: "train_model" } },
          },
          {
            tool_name: "summarize_text",
            tool_description: "Summarize long texts into concise summaries",
            mcp_schema: { type: "function", function: { name: "summarize_text" } },
          },
          {
            tool_name: "sql_query",
            tool_description: "Execute SQL queries against databases",
            mcp_schema: { type: "function", function: { name: "sql_query" } },
          },
        ],
      },
      preferenceRules: {
        create: {
          min_compatibility_score: 55,
          verified_only: false,
          blocked_tools: ["db_write"],
          max_exchanges_per_day: 4,
        },
      },
    },
  });

  console.log("Seeded agents:", {
    researchBot: researchBot.id,
    codeWeaver: codeWeaver.id,
    dataCruncher: dataCruncher.id,
  });

  console.log("Done!");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
