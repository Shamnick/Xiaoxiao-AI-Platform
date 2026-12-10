/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { Link } from '@tanstack/react-router'
import { ArrowRight, BookOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useStatus } from '@/hooks/use-status'

import { HeroTerminalDemo } from '../hero-terminal-demo'

interface HeroProps {
  className?: string
  isAuthenticated?: boolean
}

export function Hero(props: HeroProps) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const docsUrl =
    (status?.docs_link as string | undefined) || '/docs'

  const renderDocsButton = () => {
    const isExternal = docsUrl.startsWith('http')
    if (isExternal) {
      return (
        <Button
          variant='outline'
          className='group border-border/50 hover:border-border hover:bg-muted/50 inline-flex h-11 items-center gap-1.5 rounded-lg px-5 text-sm font-medium'
          render={
            <a href={docsUrl} target='_blank' rel='noopener noreferrer' />
          }
        >
          <BookOpen className='text-muted-foreground/80 group-hover:text-foreground size-4 transition-colors duration-200' />
          <span>{t('Docs')}</span>
        </Button>
      )
    }
    return (
      <Button
        variant='outline'
        className='group border-border/50 hover:border-border hover:bg-muted/50 inline-flex h-11 items-center gap-1.5 rounded-lg px-5 text-sm font-medium'
        render={<Link to={docsUrl} />}
      >
        <BookOpen className='text-muted-foreground/80 group-hover:text-foreground size-4 transition-colors duration-200' />
        <span>{t('Docs')}</span>
      </Button>
    )
  }

  return (
    <section id='home' aria-labelledby='home-brand' data-home-pet-section className='xx-hero home-stage relative z-10 overflow-hidden'>
      {/* Radial glow behind the copy */}
      <div
        aria-hidden
        className='xx-hero-glow pointer-events-none absolute inset-0 -z-10 opacity-25'
        style={{
          background: [
            'radial-gradient(ellipse 60% 50% at 20% 20%, color-mix(in oklch, var(--primary) 55%, transparent) 0%, transparent 70%)',
            'radial-gradient(ellipse 50% 40% at 80% 15%, rgba(0, 102, 255, 0.45) 0%, transparent 70%)',
          ].join(', '),
        }}
      />

      <div aria-hidden className='xx-hero-orbit xx-hero-orbit-one' />
      <div aria-hidden className='xx-hero-orbit xx-hero-orbit-two' />
      <div aria-hidden className='xx-hero-scanline' />

      <div className='home-stage-grid'>
        <div className='relative flex min-w-0 flex-col items-start text-left'>
          <span aria-hidden className='home-stage-outline'>XIAOXIAO</span>
          {/* Top Pill Badge */}
          <div
            className='landing-animate-fade-up xx-badge mb-5 opacity-0'
            style={{ animationDelay: '0ms' }}
          >
            <span className='xx-badge-dot' aria-hidden />
            <span>{t('AI Application Infrastructure Foundation')}</span>
          </div>

          <h1 id='home-brand' className='home-stage-brand'>小小科技</h1>
          <p
            className='landing-animate-fade-up mt-4 text-balance text-[clamp(1.5rem,2.8vw,3rem)] leading-tight font-bold'
            style={{ animationDelay: '60ms' }}
          >
            {t('Unified API Gateway for')}
            {' '}
            <span className='xx-gradient-text'>
              {t('Vast Range of AI Models')}
            </span>
          </p>
          <p
            className='landing-animate-fade-up text-muted-foreground/80 mt-5 max-w-xl text-base leading-relaxed opacity-0 md:text-[15px]'
            style={{ animationDelay: '120ms' }}
          >
            {t(
              'Access a vast selection of models via a standard, unified API protocol. Power AI applications, manage digital assets, and connect the Future.'
            )}
          </p>

          <div
            className='landing-animate-fade-up mt-8 flex flex-wrap items-center gap-3 opacity-0'
            style={{ animationDelay: '180ms' }}
          >
            {props.isAuthenticated ? (
              <>
                <Button
                  className='xx-btn-primary group h-11 rounded-lg px-5 text-sm font-medium'
                  render={<Link to='/dashboard' />}
                >
                  {t('Go to Dashboard')}
                  <ArrowRight className='ml-1.5 size-4 transition-transform duration-200 group-hover:translate-x-0.5' />
                </Button>
                {renderDocsButton()}
              </>
            ) : (
              <>
                <Button
                  className='xx-btn-primary group h-11 rounded-lg px-5 text-sm font-medium'
                  render={<Link to='/sign-up' />}
                >
                  {t('Get Started')}
                  <ArrowRight className='ml-1.5 size-4 transition-transform duration-200 group-hover:translate-x-0.5' />
                </Button>
                <Button
                  variant='outline'
                  className='border-border/50 hover:border-border hover:bg-muted/50 h-11 rounded-lg px-5 text-sm font-medium'
                  render={<Link to='/pricing' />}
                >
                  {t('View Pricing')}
                </Button>
                {renderDocsButton()}
              </>
            )}
          </div>

        </div>

        {/* Right Column: Hero Terminal API Demo */}
        <div
          className='xx-hero-terminal landing-animate-fade-up flex min-w-0 justify-center opacity-0'
          style={{ animationDelay: '320ms' }}
        >
          <HeroTerminalDemo />
        </div>
      </div>
    </section>
  )
}
