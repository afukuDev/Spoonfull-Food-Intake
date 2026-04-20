import { Component, OnInit, ViewChild, ElementRef } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { MenuBarComponent } from '../../shared/components/menu-bar/menu-bar.component';
import { NotifComponent } from "../../shared/components/notif/notif.component";
import { WelcomeUserComponent } from "../../shared/components/welcome-user/welcome-user.component";
import { SearchBarComponent } from "../../shared/components/search-bar/search-bar.component";
import { DateContainerComponent } from "../../shared/components/date-container/date-container.component";
import { DailyConsumptionComponent } from "../../shared/components/daily-consumption/daily-consumption.component";
import { NutrientIntakeComponent } from "../../shared/components/nutrient-intake/nutrient-intake.component";
import { Router } from '@angular/router';

@Component({
  selector: 'app-homepage',
  imports: [
    MenuBarComponent,
    FormsModule,
    NotifComponent,
    WelcomeUserComponent,
    SearchBarComponent,
    DateContainerComponent,
    DailyConsumptionComponent,
    NutrientIntakeComponent
],
  templateUrl: './homepage.component.html',
  styleUrls: ['./homepage.component.scss']
})
export class HomepageComponent implements OnInit {
  currentWeekRange: string = '';
  isSearchActive: boolean = false;
  searchQuery: string = '';
  isMobileMenuOpen = false; // for dimming main content

  @ViewChild('searchInput') searchInput!: ElementRef;

  ngOnInit() {
    this.getCurrentWeekRange();
  }

  toggleSearch(): void {
    this.isSearchActive = true;
    setTimeout(() => {
      if (this.searchInput) {
        this.searchInput.nativeElement.focus();
      }
    }, 0);
  }

  onSearchBlur(): void {
    if (!this.searchQuery.trim()) {
      this.isSearchActive = false;
    }
  }

  performSearch(): void {
    if (this.searchQuery.trim()) {
      console.log('Searching for:', this.searchQuery);
    }
  }

  getCurrentWeekRange(): void {
    const today = new Date();
    const currentDay = today.getDay();
    const daysToMonday = currentDay === 0 ? 6 : currentDay - 1;

    const monday = new Date(today);
    monday.setDate(today.getDate() - daysToMonday);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    const formatDate = (date: Date): string => {
      const month = (date.getMonth() + 1).toString();
      const day = date.getDate().toString();
      return `${month}/${day}`;
    };

    this.currentWeekRange = `${formatDate(monday)}-${formatDate(sunday)}`;
  }

  // Called by MenuBar to toggle main content dimming
  onMobileMenuToggle(isOpen: boolean) {
    this.isMobileMenuOpen = isOpen;
  }
}
