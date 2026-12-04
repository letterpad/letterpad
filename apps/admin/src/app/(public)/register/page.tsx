"use client";

import React, { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "ui/dist/index.mjs";
import { registrationDestination } from "@/components/publications/utils";

type Choice = "publication" | "reader";
const Register = () => {
  const params = useSearchParams();
  const [choice, setChoice] = useState<Choice | null>(null);
  const source = choice ? registrationDestination(choice) : "/publications";
  const callbackUrl = params.get("callbackUrl") || source;
  return (
    <div className="bg-white dark:bg-gray-900 flex flex-1 justify-center">
      <div className="w-full max-w-lg p-6 md:p-8">
        <h1 className="text-center text-2xl font-semibold text-gray-800 dark:text-white">How would you like to use Letterpad?</h1>
        <p className="mt-2 text-center text-sm text-gray-600 dark:text-gray-300">You can change this later.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button type="button" aria-pressed={choice === "publication"} onClick={() => setChoice("publication")} className={`rounded-lg border p-4 text-left ${choice === "publication" ? "border-blue-600 ring-2 ring-blue-600" : "border-gray-300 dark:border-gray-700"}`}>
            <span className="block font-semibold text-gray-900 dark:text-white">Create a publication</span>
            <span className="mt-1 block text-sm text-gray-600 dark:text-gray-300">Set up a shared space and invite a team.</span>
          </button>
          <button type="button" aria-pressed={choice === "reader"} onClick={() => setChoice("reader")} className={`rounded-lg border p-4 text-left ${choice === "reader" ? "border-blue-600 ring-2 ring-blue-600" : "border-gray-300 dark:border-gray-700"}`}>
            <span className="block font-semibold text-gray-900 dark:text-white">Continue as a reader</span>
            <span className="mt-1 block text-sm text-gray-600 dark:text-gray-300">Read, follow authors, and participate.</span>
          </button>
        </div>
        {choice ? <div className="mt-5"><AuthForm source={source} callbackUrl={callbackUrl} className="!max-w-lg p-0" view="register" /></div> : <p className="mt-5 text-center text-sm text-gray-500">Choose how you want to get started to continue.</p>}
      </div>
    </div>
  );
};
export default Register;
