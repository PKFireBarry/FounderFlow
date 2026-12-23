import Navigation from '../components/Navigation';
import Footer from '../components/Footer';
import OnThisPage, { type TocItem } from '../blog/OnThisPage';
import { socialMetadata } from '../../lib/social-metadata';

export const metadata = {
  title: "Privacy Policy | FounderFlow",
  description: "How FounderFlow collects, uses and protects your data, how directory listings of non-users are handled, and how to request correction or removal.",
  alternates: { canonical: "https://www.founderflow.space/privacy" },
  ...socialMetadata({ title: "Privacy Policy | FounderFlow", description: "How FounderFlow collects, uses and protects your data, how directory listings of non-users are handled, and how to request correction or removal.", path: "/privacy" }),
};

// Same titles as the section headings below, in order.
const toc: TocItem[] = [
  { id: 'section-1', title: '1. Information We Collect' },
  { id: 'section-2', title: '2. How We Use Your Data' },
  { id: 'section-3', title: '3. AI Processing Disclosure' },
  { id: 'section-4', title: '4. Third-Party Services' },
  { id: 'section-5', title: '5. Data Retention' },
  { id: 'section-6', title: '6. Data Security' },
  { id: 'section-7', title: '7. Your Rights' },
  { id: 'section-8', title: '8. Directory Listings (Non-Users)' },
  { id: 'section-9', title: '9. No Sale of Data' },
  { id: 'section-10', title: "10. Children's Privacy" },
  { id: 'section-11', title: '11. Changes to This Policy' },
  { id: 'section-12', title: '12. Contact' },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen text-neutral-300">
      <Navigation />
      <main className="mx-auto max-w-7xl px-4 pt-10 pb-16 sm:pt-14">
        <h1 className="text-3xl sm:text-4xl font-bold text-white mb-2">Privacy Policy</h1>
        <p className="text-sm text-neutral-400 mb-8 lg:mb-10">Last updated: March 16, 2026</p>

        <div className="reading-layout">
        <OnThisPage items={toc} />
        <div className="reading-body">
          <section id="section-1" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">1. Information We Collect</h2>
            <p className="mb-3">We collect the following types of information:</p>
            <ul className="list-disc list-inside space-y-2 text-neutral-400">
              <li>
                <span className="text-neutral-300 font-medium">Account Information:</span> When you
                sign up through Clerk, we collect your name, email address, and authentication
                credentials.
              </li>
              <li>
                <span className="text-neutral-300 font-medium">Profile &amp; Resume Data:</span> Information
                you voluntarily provide, including your resume, skills, experience, and professional
                profile details used for outreach personalization.
              </li>
              <li>
                <span className="text-neutral-300 font-medium">Usage Data:</span> Information about
                how you interact with the Service, including saved contacts, outreach records,
                kanban board activity, and generated messages.
              </li>
              <li>
                <span className="text-neutral-300 font-medium">Payment Information:</span> Billing
                details processed securely through Stripe. We do not store your full payment card
                information on our servers.
              </li>
            </ul>
          </section>

          <section id="section-2" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">2. How We Use Your Data</h2>
            <p className="mb-3">We use your information to:</p>
            <ul className="list-disc list-inside space-y-1 text-neutral-400">
              <li>Provide, maintain, and improve the Service</li>
              <li>Generate personalized AI-powered outreach messages</li>
              <li>Process payments and manage your subscription</li>
              <li>Communicate with you about your account and the Service</li>
              <li>Ensure security and prevent abuse</li>
            </ul>
          </section>

          <section id="section-3" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">3. AI Processing Disclosure</h2>
            <p>
              To generate personalized outreach messages, your profile information and resume data
              are sent to the Google Gemini API for processing. This data is transmitted securely
              and is used solely for the purpose of generating outreach content on your behalf.
              Google&apos;s use of this data is governed by their own privacy policies and terms of
              service. We recommend reviewing{" "}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-white underline underline-offset-2 hover:text-neutral-200 transition-colors"
              >
                Google&apos;s Privacy Policy
              </a>{" "}
              for more information.
            </p>
          </section>

          <section id="section-4" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">4. Third-Party Services</h2>
            <p className="mb-3">We use the following third-party services to operate the platform:</p>
            <ul className="list-disc list-inside space-y-2 text-neutral-400">
              <li>
                <span className="text-neutral-300 font-medium">Clerk</span> — Authentication and
                user account management
              </li>
              <li>
                <span className="text-neutral-300 font-medium">Firebase (Google Cloud)</span> — Data
                storage and file hosting
              </li>
              <li>
                <span className="text-neutral-300 font-medium">Stripe</span> — Payment processing
                and subscription billing
              </li>
              <li>
                <span className="text-neutral-300 font-medium">Google Gemini API</span> — AI-powered
                outreach message generation
              </li>
            </ul>
            <p className="mt-3">
              Each third-party service has its own privacy policy governing their handling of your
              data. We encourage you to review their respective policies.
            </p>
          </section>

          <section id="section-5" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">5. Data Retention</h2>
            <p>
              We retain your data for as long as your account is active or as needed to provide the
              Service. If you delete your account, we will remove your personal data within a
              reasonable timeframe, except where we are required to retain it by law.
            </p>
          </section>

          <section id="section-6" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">6. Data Security</h2>
            <p>
              We implement reasonable technical and organizational measures to protect your personal
              data against unauthorized access, alteration, disclosure, or destruction. However, no
              method of transmission over the Internet or electronic storage is completely secure,
              and we cannot guarantee absolute security.
            </p>
          </section>

          <section id="section-7" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">7. Your Rights</h2>
            <p className="mb-3">You have the right to:</p>
            <ul className="list-disc list-inside space-y-1 text-neutral-400">
              <li>Access the personal data we hold about you</li>
              <li>Request correction of inaccurate data</li>
              <li>Request deletion of your data</li>
              <li>Export your data in a portable format</li>
              <li>Withdraw consent for data processing where applicable</li>
            </ul>
            <p className="mt-3">
              To exercise any of these rights, contact us at{" "}
              <a href="mailto:info@founderflow.space" className="text-white underline underline-offset-2 hover:text-neutral-200 transition-colors">
                info@founderflow.space
              </a>.
            </p>
          </section>

          <section id="section-8" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">8. Directory Listings (Non-Users)</h2>
            <p className="mb-3">
              FounderFlow&apos;s directory includes contact information — such as a name, work email,
              LinkedIn profile, and company details — for founders and other company contacts who
              have <span className="text-neutral-300 font-medium">not</span> signed up for FounderFlow.
              This information is compiled from publicly available sources to help our users find and
              reach out to relevant contacts.
            </p>
            <p>
              If you appear in our directory but have never signed up for FounderFlow and would like
              your information removed, you can submit a request at{" "}
              <a href="/data-removal" className="text-white underline underline-offset-2 hover:text-neutral-200 transition-colors">
                founderflow.space/data-removal
              </a>. We review every request manually and will remove your listing once verified.
            </p>
          </section>

          <section id="section-9" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">9. No Sale of Data</h2>
            <p>
              We do not sell, rent, or trade your personal data to third parties. Your data is used
              exclusively to provide and improve the Service.
            </p>
          </section>

          <section id="section-10" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">10. Children&apos;s Privacy</h2>
            <p>
              FounderFlow is not intended for use by individuals under the age of 18. We do not
              knowingly collect personal information from anyone under 18. If we become aware that
              we have collected data from someone under 18, we will take steps to delete that
              information promptly.
            </p>
          </section>

          <section id="section-11" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">11. Changes to This Policy</h2>
            <p>
              We may update this Privacy Policy from time to time. We will notify users of material
              changes by updating the &quot;Last updated&quot; date. Your continued use of the
              Service after changes constitutes acceptance of the revised policy.
            </p>
          </section>

          <section id="section-12" className="reading-section">
            <h2 className="text-lg font-semibold text-white mb-3">12. Contact</h2>
            <p>
              If you have any questions about this Privacy Policy, please contact us at{" "}
              <a href="mailto:info@founderflow.space" className="text-white underline underline-offset-2 hover:text-neutral-200 transition-colors">
                info@founderflow.space
              </a>.
            </p>
          </section>
        </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
