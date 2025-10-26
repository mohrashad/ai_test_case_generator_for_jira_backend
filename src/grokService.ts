// import axios from 'axios';
import Groq from "groq-sdk";
import dotenv from 'dotenv';
import { TestCase } from './types';
import { appConfig } from './config';

dotenv.config();
function sanitizeJsonString(str: string): string {
  str = str.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
  const jsonMatch = str.match(/\{\s*"[^"]+"\s*:\s*[^{}]+\}|\[\s*\{[^{}]+\}(?:\s*,\s*\{[^{}]+\})*\s*\]/g);

  if (!jsonMatch) throw new Error('❌ No JSON object found in string.');
  let jsonStr = jsonMatch[0];

  jsonStr = jsonStr.replace(/,\s*([}\]])/g, '$1');
  jsonStr = jsonStr.trim();

  return jsonStr;
}


export async function generateTestCases(
  issues: { 
    key: string; 
    issueType: string; 
    sprint: string; 
    priority: string; 
    summary: string;
    description: string 
  }[], 
  model: string
): Promise<TestCase[]> {
  try {
    const client = new Groq({ apiKey: process.env.GROK_API_KEY, });
    const testCases: TestCase[] = [];

    let index = 1;
    for (const issue of issues) {
      const prompt = `
          You are a test case generator for Jira issues. Genrate 3-5 test cases for the given issue in a structured JSON format. Each test case should include:
            - testCaseId: A unique identifier (e.g., "TC-${issue.key}-${index + 1}").
            - issueKey: The Jira issue key (provided).
            - testStep: A clear, concise description of the test step.
            - expectedResult: The expected outcome of the test step.
            - priority: The priority of the test case, derived from the issue's priority or set to "Medium" if not specified.
            Ensure the test cases are relevant to the issue's summary and description, and format the output as a JSON array.
            
            Issue Key: ${issue.key}
            Summary: ${issue.summary}
            Description: ${issue.description || 'No description provided'}
            Issue Type: ${issue.issueType}
            Sprint: ${issue.sprint || 'None'}
            Priority: ${issue.priority || 'Medium'}
            
            Example output:
            [
              {
                "testCaseId": "TC-ISSUEKEY-1",
                "issueKey": "ISSUEKEY",
                "testStep": "Step description",
                "expectedResult": "Expected outcome",
                "priority": "High"
              },
              ...
            ]
      `;
      

      const response = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: 'You are a test case generator that responds in structured JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: appConfig.temperature,
        max_tokens: 1024,
      });
      // const response = await axios.post('https://api.x.ai/v1/chat/completions', {
      //   model,
      //   messages: [
      //     { role: 'system', content: 'You are a test case generator for Jira issues. Generate 3-5 test steps and expected results.' },
      //     { role: 'user', content: `Issue: ${issue.summary}. Description: ${issue.description}. Generate test cases.` },
      //   ],
      //   temperature: appConfig.temperature,
      //   max_tokens: 1024,
      // }, {
      //   headers: {
      //     Authorization: `Bearer ${process.env.GROK_API_KEY}`,
      //     'Content-Type': 'application/json',
      //   },
      // });

      const generated = response.choices[0].message.content?.trim() || '';  
      console.log(generated);
      
      const parsedTestCases = JSON.parse(typeof generated === 'string'? sanitizeJsonString(generated) : generated);

      testCases.push(
        ...parsedTestCases.map((tc: any, index: number) => ({
          testCaseId: tc.testCaseId || `TC-${issue.key}-${index + 1}`,
          issueKey: tc.issueKey || issue.key,
          testStep: tc.testStep || 'Placeholder test step',
          expectedResult: tc.expectedResult || 'Placeholder result',
          priority: tc.priority || issue.priority || 'Medium',
        }))
      );
    }


    return testCases;
  } catch (error: any) {
    console.error(error);
    throw error;
  }
}