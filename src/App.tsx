import { SiteLayout } from './components/SiteLayout';
import { Hero } from './components/Hero';
import { PromoSection } from './components/PromoSection';
import { WorksMarquee } from './components/WorksMarquee';
import { ServicesSection } from './components/ServicesSection';
import { MaintenancePlanSection } from './components/MaintenancePlanSection';
import { BeforeAfterSection } from './components/BeforeAfterSection';
import { ProcessSection } from './components/ProcessSection';
import { RoofAnimationSection } from './components/RoofAnimationSection';
import { WorkGallerySection } from './components/WorkGallerySection';
import { WarrantySection } from './components/WarrantySection';
import { CoverageZonesSection } from './components/CoverageZonesSection';
import { TestimonialSection } from './components/TestimonialSection';
import { FaqSection } from './components/FaqSection';
import { CallToAction } from './components/CallToAction';

export default function App() {
  return (
    <SiteLayout>{({ openQuote, openDiagnostic }) => <>
        <Hero onOpenQuote={() => openQuote()} />
        <WorksMarquee />
        <PromoSection />
        <ServicesSection onSelectServiceForQuote={openQuote} />
        <MaintenancePlanSection />
        <BeforeAfterSection />
        <ProcessSection onOpenDiagnostic={openDiagnostic} />
        <RoofAnimationSection />
        <WorkGallerySection />
        <WarrantySection />
        <CoverageZonesSection />
        <TestimonialSection />
        <FaqSection />
        <CallToAction />
    </>}</SiteLayout>
  );
}
