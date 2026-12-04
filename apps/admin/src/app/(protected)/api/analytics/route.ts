/* eslint-disable no-console */
import { BetaAnalyticsDataClient } from "@google-analytics/data";
import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { getPublicationSiteUrl, publicationCookieValue, PUBLICATION_HEADER, resolvePublicationAccess } from "@/lib/publications";

import { getServerSession } from "@/graphql/context";

import {
  reportAllTimeReads,
  reportCountry,
  reportDevice,
  reportReads,
  reportReferral,
  reportSessionPerDay,
  reportViewPerPage,
  totalAll,
} from "./reportQuery";
import {
  DateRangeEnum,
  ProcessedCountryData,
  ProcessedDeviceData,
  ProcessedReferralData,
  ProcessedReportData,
  ProcessedSessionsPerDayData,
} from "./types";
import { getDateRanges } from "../../../../components/analytics/utils";

let client: BetaAnalyticsDataClient;

export const createAnalyticsDataClient = () => {
  if (client) return client;
  client = new BetaAnalyticsDataClient({
    credentials: {
      client_email: process.env.GA_CLIENT_EMAIL!,
      private_key: process.env.GA_PRIVATE_KEY!,
    },
  });
  return client;
};

export async function GET(req: Request) {
  const session = await getServerSession();
  if (!session?.user?.email) {
    return NextResponse.json(
      { error: "You are not authorized" },
      { status: 401 }
    );
  }

  const publication = await resolvePublicationAccess(prisma, session.user.id,
    req.headers.get(PUBLICATION_HEADER), publicationCookieValue(req.headers.get("cookie")));
  if (publication?.role !== "owner") return NextResponse.json(
    { error: "Only the publication owner can view publication analytics" }, { status: 403 });
  if (process.env.LETTERPAD_PREVIEW === "true") return NextResponse.json(
    { error: "Analytics are disabled for the isolated preview" }, { status: 503 });
  const site_url = await getPublicationSiteUrl(prisma, publication);
  const params = new URL(req.url).searchParams;
  const startDate = params.get("startDate");
  const endDate = params.get("endDate");
  const prevStartDate = params.get("prevStartDate");
  const prevEndDate = params.get("prevEndDate");

  const dateRanges = [
    {
      startDate,
      endDate,
    },
  ];

  const prevDateRanges = [
    {
      startDate: prevStartDate,
      endDate: prevEndDate,
    },
  ];

  let [response, nextRes] = await Promise.all([
    runReport1(dateRanges, site_url),
    runReport2(dateRanges, prevDateRanges, site_url),
  ]);
  if (response?.data) {
    response.data = response?.data.map((item) => {
      return {
        ...item,
        reads:
          nextRes?.reads?.find((read) => read.pagePath === item.pagePath)
            ?.reads || 0,
      };
    });
  }
  return NextResponse.json({ ...response, ...nextRes });
}

const queries = [
  reportViewPerPage,
  reportReferral,
  reportCountry,
  reportSessionPerDay,
  reportDevice,
];
export async function runReport1(dateRanges: any, site_url: string) {
  const response = await createAnalyticsDataClient()
    .batchRunReports({
      property: `properties/${process.env.GA_PROPERTY_ID}`,
      requests: [
        ...queries.map((query) => ({ ...query(site_url).query, dateRanges })),
      ],
    })
    .catch(console.log);

  if (!response || !response[0].reports) {
    return null;
  }
  const [{ reports }] = response;

  const result = queries.map((query, index) =>
    query(site_url).parser(reports[index])
  );
  return Object.assign({}, ...result) as {
    data: ProcessedReportData[];
    referals: ProcessedReferralData[];
    countries: ProcessedCountryData[];
    sessionsPerDay: ProcessedSessionsPerDayData[];
    device: ProcessedDeviceData[];
  };
}

export async function runReport2(
  dateRanges: any,
  prevDateRanges: any,
  site_url: string
) {
  const range30Days = getDateRanges(DateRangeEnum.last90Days);
  const dateRanges30 = [
    {
      startDate: range30Days.startDate,
      endDate: range30Days.endDate,
    },
  ];
  const response = await createAnalyticsDataClient()
    .batchRunReports({
      property: `properties/${process.env.GA_PROPERTY_ID}`,
      requests: [
        { ...totalAll(site_url).query, dateRanges },
        { ...totalAll(site_url).query, dateRanges: prevDateRanges },
        { ...reportReads(site_url).query, dateRanges },
        { ...reportAllTimeReads(site_url).query, dateRanges: dateRanges30 },
      ],
    })
    .catch(console.log);

  if (!response || !response[0].reports) {
    return null;
  }
  const [{ reports }] = response;
  const result = {
    ...totalAll(site_url).parser(reports[0], reports[1]),
    ...reportReads(site_url).parser(reports[2]),
    ...reportAllTimeReads(site_url).parser(reports[3]),
  };
  return result;
}
