import { useState } from 'react'
import { AqiDashboard } from './components/aqi/AqiDashboard'
import { SmogChat } from './components/assistant/SmogChat'
import { CommunityHub } from './components/community/CommunityHub'
import { DashboardShell } from './components/layout/DashboardShell'
import { HeaderBar } from './components/layout/HeaderBar'
import { ActionHub } from './components/planner/ActionHub'
import { ProfileBar } from './components/planner/ProfileBar'
import { useAirQuality } from './hooks/useAirQuality'
import { useSmogAssistant } from './hooks/useSmogAssistant'
import type { UserLifestyleProfile } from './types'

const DEFAULT_PROFILE: UserLifestyleProfile = {
  mode: 'family',
  householdSize: 4,
  sensitivities: ['children', 'respiratory'],
  commuteMode: 'private-car',
  dailyCommuteMinutes: 40,
  hasHepaPurifier: false,
  homeVentilationType: 'natural',
  cookingFuel: 'lpg-piped',
  outdoorExerciseMinutes: 30,
  budgetTier: 'low-cost',
}

export function App() {
  const [committedProfile, setCommittedProfile] =
    useState<UserLifestyleProfile>(DEFAULT_PROFILE)

  const {
    airQuality,
    selectedCity,
    isLoading,
    error: cityError,
    selectCity,
    selectPlace,
    refresh,
  } = useAirQuality('Delhi')

  const {
    plan,
    isDemoMode,
    notice,
    isGeneratingPlan,
    planError,
    messages,
    isReplying,
    chatError,
    hasApiKey,
    regeneratePlan,
    sendChatMessage,
    clearChat,
    updateRuntimeApiKey,
    clearRuntimeApiKey,
  } = useSmogAssistant({
    airQuality,
    profile: committedProfile,
    autoGenerate: true,
  })

  return (
    <DashboardShell
      header={
        <HeaderBar
          selectedCity={selectedCity}
          isLoadingCity={isLoading}
          cityError={cityError}
          isDemoMode={isDemoMode}
          hasApiKey={hasApiKey}
          onSelectCity={(city) => {
            void selectCity(city)
          }}
          onSelectPlace={(place) => {
            void selectPlace(place)
          }}
          onUpdateApiKey={updateRuntimeApiKey}
          onClearApiKey={clearRuntimeApiKey}
        />
      }
    >
      <AqiDashboard
        airQuality={airQuality}
        isLoading={isLoading}
        onRefresh={() => {
          void refresh()
        }}
      />

      <ProfileBar
        committedProfile={committedProfile}
        onApplyProfile={setCommittedProfile}
        isUpdatingPlan={isGeneratingPlan}
      />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {committedProfile.mode === 'community' && (
            <CommunityHub airQuality={airQuality} profile={committedProfile} />
          )}

          <ActionHub
            airQuality={airQuality}
            profile={committedProfile}
            plan={plan}
            isGenerating={isGeneratingPlan}
            isDemoMode={isDemoMode}
            notice={notice}
            error={planError}
            onRetry={() => {
              void regeneratePlan(true)
            }}
          />
        </div>

        <div className="lg:col-span-4">
          <SmogChat
            airQuality={airQuality}
            profile={committedProfile}
            messages={messages}
            isReplying={isReplying}
            chatError={chatError}
            isDemoMode={isDemoMode}
            onSendMessage={sendChatMessage}
            onClearChat={clearChat}
          />
        </div>
      </div>
    </DashboardShell>
  )
}

export default App
