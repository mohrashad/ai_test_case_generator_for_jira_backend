import axios from 'axios';
import { JiraProject, JiraIssueType, JiraBoard, JiraSprint, JiraIssue, JiraPriority } from './types';

export class JiraService {
  private baseUrl: string;
  private accessToken: string;
  private cloudId: string;
  private email: string;
  private token: string;
  private issuesBaseUrl: string;

  constructor(accessToken: string, cloudId: string) {
    this.token = process.env.JIRA_TOKEN ?? ''
    this.email = process.env.JIRA_EMAIL ?? ''
    this.accessToken = accessToken;
    this.cloudId = cloudId;
    this.baseUrl = `https://api.atlassian.com/ex/jira/${cloudId}/rest`;
    this.issuesBaseUrl = `https://dipdux.atlassian.net`
  }

  async getProjects(): Promise<JiraProject[]> {
    const response = await axios.get(`${this.baseUrl}/api/3/project/search`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    
    return response.data.values;
  }

  async getIssueTypes(projectId: string): Promise<JiraIssueType[]> {
    const response = await axios.get(`${this.baseUrl}/api/3/issuetype/project?projectId=${projectId}`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    return response.data;
  }

  async getBoards(projectKeyOrId: string): Promise<JiraBoard[]> {
    const response = await axios.get(`${this.baseUrl}/agile/1.0/board?projectKeyOrId=${projectKeyOrId}`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    return response.data.values;
  }

  async getSprints(boardId: number, state?: string): Promise<JiraSprint[]> {
    try {
      const params = state ? { state } : { state: 'active,future,closed' };
      const response = await axios.get(`${this.baseUrl}/agile/1.0/board/${boardId}/sprint`, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
        params,
      });
      
      return response.data.values;
    } catch (error) {
      console.error('Failed to fetch sprints:', error);
      return [];
    }
  }

  async getPriorities(): Promise<JiraPriority[]> {
    try {
      const response = await axios.get(`${this.baseUrl}/api/3/priority`, {
        headers: { Authorization: `Bearer ${this.accessToken}` },
      });
      return response.data;
    } catch (error) {
      console.error('Failed to fetch priorities:', error);
      return [];
    }
  }

  async searchIssues(jql: string): Promise<JiraIssue[]> {
    try {
      if (!this.email || !this.token) throw new Error('failed to get issues');
      const auth = Buffer.from(`${this.email}:${this.token}`).toString("base64");
      console.log(jql);
      
      const response = await axios.get( `${this.issuesBaseUrl}/rest/api/3/search/jql`,
        {
          params: {
            jql,
            fields: ['summary', 'description', 'issuetype', 'sprint', 'priority', 'key'].join(','),
          },
          headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        }
      );
      return response.data.issues;
    } catch (error: any) {
      console.error('Failed to search issues:', error);
      if (axios.isAxiosError(error) && error.response) {
        if (error.response.status === 410) {
          throw new Error(
            `Failed to search issues: The project or issue type in the JQL query "${jql}" is no longer available. Please verify the project and issue type IDs.`
          );
        }
        throw new Error(
          `Failed to search issues: ${error.response.data.errorMessages?.join(', ') || error.response.data.message || error.message}`
        );
      }
      throw new Error(`Failed to search issues: ${error.message}`);
    }
  }
}