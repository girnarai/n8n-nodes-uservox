import type { IAllExecuteFunctions, IDataObject, IHttpRequestOptions, JsonObject } from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

export const DEFAULT_BASE_URL = 'https://crm.uservox.ai/api/v1';
export const CREDENTIAL_TYPE = 'userVoxApi';

export function normalizeBaseUrl(raw?: string): string {
	const value = (raw || DEFAULT_BASE_URL).trim().replace(/\/+$/, '');
	return value || DEFAULT_BASE_URL;
}

/** Call the UserVox API with the node credential (Bearer project token). */
export async function userVoxRequest<T = IDataObject>(
	ctx: IAllExecuteFunctions,
	options: IHttpRequestOptions,
): Promise<T> {
	const credentials = await ctx.getCredentials<{ baseUrl?: string }>(CREDENTIAL_TYPE);
	const baseURL = normalizeBaseUrl(credentials.baseUrl);
	try {
		return (await ctx.helpers.httpRequestWithAuthentication.call(ctx, CREDENTIAL_TYPE, {
			...options,
			baseURL,
			json: true,
		})) as T;
	} catch (error) {
		throw new NodeApiError(ctx.getNode(), error as JsonObject);
	}
}

/** Resolve the project id bound to the API token (`GET /project`). */
export async function getProjectId(ctx: IAllExecuteFunctions): Promise<string> {
	const me = await userVoxRequest<{ projectId?: string; title?: string | null }>(ctx, {
		method: 'GET',
		url: '/project',
	});
	if (!me.projectId) {
		throw new NodeOperationError(ctx.getNode(), 'Could not resolve the project for this API key');
	}
	return me.projectId;
}

/** Parse a JSON parameter into a plain object; empty input yields {}. */
export function parseJsonObject(
	ctx: IAllExecuteFunctions,
	value: unknown,
	label: string,
): IDataObject {
	if (value === undefined || value === null || value === '') return {};
	if (typeof value === 'object' && !Array.isArray(value)) return value as IDataObject;
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (!trimmed) return {};
		let parsed: unknown;
		try {
			parsed = JSON.parse(trimmed);
		} catch {
			throw new NodeOperationError(ctx.getNode(), `${label} must be valid JSON`);
		}
		if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
			return parsed as IDataObject;
		}
		throw new NodeOperationError(ctx.getNode(), `${label} must be a JSON object`);
	}
	return {};
}
