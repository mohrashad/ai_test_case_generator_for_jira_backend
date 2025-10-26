export interface JiraProject {
  id: string;
  key: string;
  name: string;
}

export interface JiraIssueType {
  id: string;
  name: string;
}

export interface JiraBoard {
  id: number;
  name: string;
}

export interface JiraSprint {
  id: number;
  name: string;
}

export interface JiraPriority {
  id: string;
  name: string;
}

export interface JiraIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    description?: string;
    issuetype?: { id: string; name: string };
    sprint?: { id: number; name: string };
    priority?: { id: string; name: string };
  };
}

export interface TestCase {
  testCaseId: string;
  issueKey: string;
  testStep: string;
  expectedResult: string;
  priority: string;
}

export interface Config {
  defaultModel: string;
  defaultExportFormat: string;
  temperature: number;
}